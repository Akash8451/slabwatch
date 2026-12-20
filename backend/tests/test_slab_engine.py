import unittest
from datetime import datetime, timezone
from shared.slab_engine import compute_bill, project_cycle, extract_meter_kwh_from_rekognition


class TestSlabEngine(unittest.TestCase):
    def test_uppcl_urban_bill_250_units(self):
        # 150 * 5.50 = 825; 100 * 6.00 = 600; energy = 1425; fixed = 2 * 110 = 220; duty 5% of 1425 = 71.25
        bill = compute_bill(250, 2.0, "UPPCL_URBAN")
        self.assertEqual(bill["energyCharge"], 1425.0)
        self.assertEqual(bill["fixedCharge"], 220.0)
        self.assertEqual(bill["electricityDuty"], 71.25)
        self.assertEqual(bill["totalBill"], 1716.25)
        self.assertEqual(bill["currentSlab"], "151-300 units")

    def test_projection_red_risk_and_heater_hours(self):
        # Day 15 of 30: used 180 units -> burn rate 12/day -> projected 360 units (> 300 slab)
        # 60 units over 300 over 15 remaining days => 60 / (15 * 2 kW) = 2.0 hrs/day
        now = datetime(2026, 12, 15, tzinfo=timezone.utc)
        proj = project_cycle(
            latest_kwh=1180.0,
            cycle_start_kwh=1000.0,
            cycle_start_day=1,
            sanctioned_load_kw=2.0,
            discom_code="UPPCL_URBAN",
            now_dt=now,
        )
        self.assertEqual(proj["usedUnits"], 180.0)
        self.assertEqual(proj["projectedUnits"], 360.0)
        self.assertEqual(proj["slabRisk"], "RED")
        self.assertEqual(proj["heaterHoursToCutPerDay"], 2.0)
        self.assertGreater(proj["potentialSavingsInr"], 0)

    def test_rekognition_lcd_extractor_ignores_serial_and_picks_tallest_digits(self):
        fake_blocks = [
            {
                "BlockType": "WORD",
                "Text": "240V",
                "Confidence": 99.5,
                "Geometry": {"BoundingBox": {"Height": 0.03}},
            },
            {
                "BlockType": "WORD",
                "Text": "2026",
                "Confidence": 99.0,
                "Geometry": {"BoundingBox": {"Height": 0.02}},
            },
            {
                "BlockType": "WORD",
                "Text": "04218.5",
                "Confidence": 96.4,
                "Geometry": {"BoundingBox": {"Height": 0.14}},
            },
            {
                "BlockType": "WORD",
                "Text": "50Hz",
                "Confidence": 98.0,
                "Geometry": {"BoundingBox": {"Height": 0.02}},
            },
        ]
        res = extract_meter_kwh_from_rekognition(fake_blocks, min_kwh=4000.0)
        self.assertEqual(res["kwh"], 4218.5)
        self.assertEqual(res["confidence"], 96.4)
        self.assertFalse(res["needsManualReview"])


if __name__ == "__main__":
    unittest.main()
