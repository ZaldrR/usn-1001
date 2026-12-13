from django.core.management.base import BaseCommand
from django.db import transaction

from registration import usn_api
from registration.models import USNAvailabilitySlot, USNCompetition, USNGame


class Command(BaseCommand):
    help = "Import one USN competition, its games and availability slots into SQLite."

    def add_arguments(self, parser):
        parser.add_argument("competition_id", type=int)

    def handle(self, *args, **options):
        identifier = options["competition_id"]
        page = 1
        listing = {}
        while True:
            response = usn_api.competitions(page=page)
            listing = next((item for item in response["results"] if item["id"] == identifier), {})
            if listing or page * response["page_size"] >= response["total_count"] or not response["results"]:
                break
            page += 1
        detail = usn_api.competition(identifier)
        games = usn_api.games(identifier)
        slots = usn_api.time_slots(identifier)
        if detail["id"] != identifier or any(s["competition_id"] != identifier for s in slots):
            raise ValueError("USN returned inconsistent competition identifiers")
        with transaction.atomic():
            competition, _ = USNCompetition.objects.update_or_create(
                external_id=identifier, defaults={
                    "name": detail["name"],
                    "metadata": {key: detail[key] for key in
                                 ("date_start", "date_end", "competition_type") if key in detail} | {
                        "description": detail.get("description") or listing.get("description") or "",
                        "location": detail.get("location") or listing.get("location") or "",
                        "registration_flags": {
                            role: bool(listing.get(role.lower() + "_entry_open"))
                            for role in ("Player", "Voter", "Adviser", "Viewer")
                        },
                    },
                },
            )
            for game in games:
                USNGame.objects.update_or_create(
                    competition=competition, external_id=game["id"],
                    defaults={"start_time": game["start_time"], "end_time": game["end_time"]},
                )
            for slot in slots:
                USNAvailabilitySlot.objects.update_or_create(
                    competition=competition, external_id=slot["id"],
                    defaults={"day": slot["slot_day"], "start_time": slot["start_time"],
                              "end_time": slot["end_time"]},
                )
        self.stdout.write(f"{identifier}: games={len(games)}, slots={len(slots)}")
