from __future__ import annotations

import csv
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("generate_sample_data.py")


class GenerateSampleDataTests(unittest.TestCase):
    def run_generator(self, *arguments: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(SCRIPT), *arguments],
            check=False,
            capture_output=True,
            text=True,
        )

    def test_help_is_available(self) -> None:
        result = self.run_generator("--help")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Generate plausible random CSV responses", result.stdout)

    def test_default_grid_produces_valid_ratings(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "responses.csv"
            result = self.run_generator(
                "--seed", "42", "--testers", "2", "--output", str(output)
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            with output.open("r", encoding="utf-8", newline="") as handle:
                rows = list(csv.DictReader(handle))

        self.assertEqual(len(rows), 50)
        self.assertEqual(len({row["mixture_id"] for row in rows}), 25)
        for row in rows:
            for field in ("liking", "sweetness", "sourness"):
                self.assertIn(int(row[field]), range(1, 6))

    def test_planner_mapping_can_generate_blind_codes(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            mapping = Path(directory) / "mapping.csv"
            output = Path(directory) / "responses.csv"
            with mapping.open("w", encoding="utf-8", newline="") as handle:
                writer = csv.writer(handle)
                writer.writerow(["sample_code", "mixture_id", "lemon_factor", "sugar_factor"])
                writer.writerow(["472", "L70-S70", "0.70", "0.70"])
                writer.writerow(["815", "L130-S130", "1.30", "1.30"])

            result = self.run_generator(
                "--seed", "9", "--testers", "3", "--mapping", str(mapping),
                "--identifier", "sample_code", "--output", str(output),
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            with output.open("r", encoding="utf-8", newline="") as handle:
                rows = list(csv.DictReader(handle))

        self.assertEqual(len(rows), 6)
        self.assertEqual({row["sample_code"] for row in rows}, {"472", "815"})


if __name__ == "__main__":
    unittest.main()
