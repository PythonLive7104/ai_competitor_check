import hashlib
import logging
import re
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

logger = logging.getLogger(__name__)

_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)


def _requests_session() -> requests.Session:
    session = requests.Session()
    retry = Retry(
        total=3,
        connect=3,
        read=3,
        backoff_factor=0.7,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=frozenset(["GET", "HEAD"]),
        raise_on_status=False,
    )
    adapter = HTTPAdapter(max_retries=retry)
    session.mount("http://", adapter)
    session.mount("https://", adapter)
    return session


def normalize_homepage_url(url: str) -> str:
    u = url.strip()
    if not u.startswith(("http://", "https://")):
        u = "https://" + u
    parsed = urlparse(u)
    if not parsed.netloc:
        raise ValueError("Invalid URL")
    return f"{parsed.scheme or 'https'}://{parsed.netloc}/"


def _parse_html(html: str) -> BeautifulSoup:
    """Prefer lxml; fall back to html.parser if lxml is unavailable or fails."""
    for parser in ("lxml", "html.parser"):
        try:
            return BeautifulSoup(html, parser)
        except Exception:
            continue
    raise ValueError("Could not parse HTML with lxml or html.parser")


def fetch_homepage_plaintext(url: str, timeout: tuple[float, float] | float = (18, 42)) -> str:
    """
    Fetch homepage HTML and return sanitized plain text (scripts/styles removed).
    Uses retries, sane encoding detection, and logs the final URL after redirects.
    """
    final_url = normalize_homepage_url(url)
    connect_t, read_t = timeout if isinstance(timeout, tuple) else (15, float(timeout))

    session = _requests_session()
    try:
        r = session.get(
            final_url,
            headers={
                "User-Agent": _USER_AGENT,
                "Accept": "text/html,application/xhtml+xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
                "Accept-Encoding": "gzip, deflate",
                "Cache-Control": "no-cache",
                "Pragma": "no-cache",
            },
            timeout=(connect_t, read_t),
            allow_redirects=True,
        )
        r.raise_for_status()
    except requests.RequestException as exc:
        logger.warning("Homepage fetch failed url=%s: %s", final_url, exc)
        raise

    resolved = r.url
    if resolved != final_url:
        logger.info("Homepage redirect %s -> %s", final_url, resolved)

    text_body = r.text
    if not (text_body or "").strip():
        # Fall back to decoded bytes when encoding was wrong
        raw = r.content
        if not raw:
            raise ValueError("Empty response body")
        enc = r.encoding
        if enc is None or enc.lower() in ("iso-8859-1", ""):
            enc = (
                requests.utils.get_encoding_from_headers(r.headers)
                or getattr(r, "apparent_encoding", None)
                or "utf-8"
            )
        try:
            text_body = raw.decode(enc, errors="replace")
        except LookupError:
            text_body = raw.decode("utf-8", errors="replace")

    if not (text_body or "").strip():
        raise ValueError("Empty response body")

    soup = _parse_html(text_body)
    for tag in soup(["script", "style", "noscript", "svg", "canvas", "iframe", "template"]):
        tag.decompose()
    text = soup.get_text(separator="\n")
    text = re.sub(r"\n{3,}", "\n\n", text)
    out = text.strip()
    if not out:
        raise ValueError("No text extracted from page")
    return out


def content_fingerprint(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()[:32]
