"""Unit tests for Clear Air Window confidence scoring and ranking."""

import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

from grounds_data import AHMEDABAD_GROUNDS
from scoring import compute_confidence, haversine_km, rank_grounds, score_ground


class TestScoring(unittest.TestCase):
    def test_haversine_known_distance(self):
        # Gujarat University to Motera is roughly 8 km
        gu = AHMEDABAD_GROUNDS[0]
        motera = AHMEDABAD_GROUNDS[3]
        dist = haversine_km(gu["latitude"], gu["longitude"], motera["latitude"], motera["longitude"])
        self.assertGreater(dist, 6.0)
        self.assertLess(dist, 11.0)

    def test_nearby_fresh_has_high_confidence_and_narrow_band(self):
        near_fresh = compute_confidence(distance_km=0.5, age_minutes=10)
        far_stale = compute_confidence(distance_km=9.5, age_minutes=220)

        self.assertEqual(near_fresh["confidenceTier"], "High")
        self.assertEqual(far_stale["confidenceTier"], "Low")
        self.assertGreater(near_fresh["confidenceScore"], far_stale["confidenceScore"])
        self.assertLess(near_fresh["uncertaintyMargin"], far_stale["uncertaintyMargin"])

    def test_fresh_nearby_beats_slightly_lower_but_stale_distant(self):
        sample_series = [
            {"time": "2026-12-20T07:00", "hour": 7, "label": "07:00", "usAqi": 155, "pm25": 60.0, "pm10": 95.0},
            {"time": "2026-12-20T15:00", "hour": 15, "label": "15:00", "usAqi": 115, "pm25": 40.0, "pm10": 68.0},
        ]
        reliable = score_ground(
            ground=AHMEDABAD_GROUNDS[0],
            raw_aqi=138,
            pm25=51.0,
            pm10=84.0,
            hourly_series=sample_series,
            distance_km_override=0.5,
            age_minutes_override=12,
        )
        unreliable = score_ground(
            ground=AHMEDABAD_GROUNDS[4],
            raw_aqi=128,
            pm25=47.0,
            pm10=78.0,
            hourly_series=sample_series,
            distance_km_override=9.5,
            age_minutes_override=220,
        )
        ranked = rank_grounds([unreliable, reliable])
        self.assertEqual(ranked[0]["id"], reliable["id"])
        self.assertGreater(ranked[0]["captainSuitability"], ranked[1]["captainSuitability"])


if __name__ == "__main__":
    unittest.main()
