"""Read-only access to the USN Competition API."""
import base64
import json
import os
from urllib.error import HTTPError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from django.conf import settings


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _read(path, **params):
    base = settings.USN_API_BASE_URL.rstrip("/")
    if urlsplit(base).scheme != "https":
        raise ValueError("USN_API_BASE_URL must use HTTPS")
    authorization = base64.b64encode(
        (os.environ["USN_API_USERNAME"] + ":" + os.environ["USN_API_PASSWORD"]).encode()
    ).decode()
    request = Request(
        base + path + "?" + urlencode(params),
        headers={"Accept": "application/json", "Authorization": "Basic " + authorization},
    )
    with build_opener(NoRedirect()).open(request, timeout=10) as response:
        return json.load(response)


def competitions(page=1, page_size=20):
    return _read("/competitions/", page=page, page_size=page_size)


def competition(competition_id):
    return _read(f"/competitions/{int(competition_id)}/")


def games(competition_id):
    return _read(f"/competitions/{int(competition_id)}/games/")


def time_slots(competition_id):
    return _read("/time-slots/", competition_id=int(competition_id))


def applications():
    return _read("/applications/list/")


def participant_by_email(email):
    try:
        return _read(f"/users/by-email/{quote(email, safe='')}/")
    except HTTPError as error:
        if error.code == 404:
            with error:
                if json.load(error).get("detail") == "User not found":
                    return None
        raise
