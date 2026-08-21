#!/usr/bin/env python3
"""Generate plausible tasting-response CSV data for Lemon Lab.

The generator uses only Python's standard library. By default it creates the
traditional 5 x 5 formulation grid with eight responses per formulation.
Ratings are random, but they follow a plausible preference surface: tasters
generally like recipes near their personal lemon/sugar ideal and request more
or less of an ingredient when a formulation is far from that ideal.
"""

from __future__ import annotations

import argparse
import csv
import random
import secrets
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


TRADITIONAL_LEMON_FRACTION = 0.133
TRADITIONAL_SUGAR_FRACTION = 0.107


@dataclass(frozen=True)
class Formulation:
    mixture_id: str
    lemon_factor: float
    sugar_factor: float
    sample_code: str | None = None


def clamp_rating(value: float) -> int:
    """Round a continuous score to an integer on the experiment's 1-5 scale."""
    return max(1, min(5, round(value)))


def validate_formulation(
    formulation: Formulation, water_fraction: float | None = None
) -> None:
    if formulation.lemon_factor < 0 or formulation.sugar_factor < 0:
        raise ValueError(f"{formulation.mixture_id}: ingredient factors cannot be negative")
    if water_fraction is None:
        water_fraction = (
            1
            - TRADITIONAL_LEMON_FRACTION * formulation.lemon_factor
            - TRADITIONAL_SUGAR_FRACTION * formulation.sugar_factor
        )
    if water_fraction < 0:
        raise ValueError(f"{formulation.mixture_id}: factors produce a negative water fraction")


def default_formulations(range_percent: float, levels: int) -> list[Formulation]:
    if levels < 3 or levels % 2 == 0:
        raise ValueError("levels must be an odd integer of at least 3")
    if not 0 <= range_percent <= 100:
        raise ValueError("range-percent must be between 0 and 100")

    half_range = range_percent / 100
    step = (2 * half_range) / (levels - 1)
    factors = [round(1 - half_range + index * step, 10) for index in range(levels)]
    formulations = [
        Formulation(
            mixture_id=f"L{round(lemon * 100)}-S{round(sugar * 100)}",
            lemon_factor=lemon,
            sugar_factor=sugar,
        )
        for lemon in factors
        for sugar in factors
    ]
    if len({item.mixture_id for item in formulations}) != len(formulations):
        raise ValueError("the chosen range and levels produce duplicate rounded mixture IDs")
    for formulation in formulations:
        validate_formulation(formulation)
    return formulations


def normalized_row(row: dict[str, str | None]) -> dict[str, str]:
    return {
        key.strip().lower().replace(" ", "_").replace("-", "_"): (value or "").strip()
        for key, value in row.items()
        if key is not None
    }


def formulations_from_mapping(path: Path) -> list[Formulation]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None:
            raise ValueError("mapping CSV is empty")
        formulations: list[Formulation] = []
        for row_number, raw_row in enumerate(reader, start=2):
            row = normalized_row(raw_row)
            try:
                formulation = Formulation(
                    mixture_id=row["mixture_id"],
                    lemon_factor=float(row["lemon_factor"]),
                    sugar_factor=float(row["sugar_factor"]),
                    sample_code=row.get("sample_code") or None,
                )
            except KeyError as error:
                raise ValueError(f"mapping CSV is missing required column {error.args[0]!r}") from error
            except ValueError as error:
                raise ValueError(f"mapping row {row_number} has a nonnumeric factor") from error
            if not formulation.mixture_id:
                raise ValueError(f"mapping row {row_number} has no mixture_id")
            explicit_water_fraction: float | None = None
            try:
                if row.get("water_fraction"):
                    explicit_water_fraction = float(row["water_fraction"])
                elif row.get("water_percent"):
                    explicit_water_fraction = float(row["water_percent"]) / 100
            except ValueError as error:
                raise ValueError(f"mapping row {row_number} has invalid water content") from error
            validate_formulation(formulation, explicit_water_fraction)
            formulations.append(formulation)

    if not formulations:
        raise ValueError("mapping CSV has no formulation rows")
    mixture_ids = [item.mixture_id for item in formulations]
    if len(set(mixture_ids)) != len(mixture_ids):
        raise ValueError("mapping CSV contains duplicate mixture IDs")
    return formulations


def generate_responses(
    formulations: Iterable[Formulation],
    *,
    testers: int,
    response_rate: float,
    optimum_lemon: float,
    optimum_sugar: float,
    identifier: str,
    rng: random.Random,
) -> list[dict[str, str | int]]:
    responses: list[dict[str, str | int]] = []
    for formulation in formulations:
        if identifier == "sample_code" and not formulation.sample_code:
            raise ValueError(
                f"{formulation.mixture_id} has no sample_code; use a planner export with blind codes"
            )

        for _ in range(testers):
            if rng.random() > response_rate:
                continue

            # Individual ideals make the data heterogeneous without making it arbitrary.
            ideal_lemon = max(0.65, min(1.45, rng.gauss(optimum_lemon, 0.10)))
            ideal_sugar = max(0.65, min(1.45, rng.gauss(optimum_sugar, 0.11)))
            lemon_distance = formulation.lemon_factor - ideal_lemon
            sugar_distance = formulation.sugar_factor - ideal_sugar
            balance_distance = (
                formulation.lemon_factor
                - formulation.sugar_factor
                - (ideal_lemon - ideal_sugar)
            )

            latent_liking = (
                4.85
                - 7.2 * lemon_distance**2
                - 6.5 * sugar_distance**2
                - 1.2 * balance_distance**2
                + rng.gauss(0, 0.52)
            )
            sweetness = 3 + 5.2 * sugar_distance + rng.gauss(0, 0.42)
            sourness = 3 + 5.2 * lemon_distance + rng.gauss(0, 0.42)

            id_value = (
                formulation.sample_code
                if identifier == "sample_code"
                else formulation.mixture_id
            )
            responses.append(
                {
                    identifier: id_value or "",
                    "liking": clamp_rating(latent_liking),
                    "sweetness": clamp_rating(sweetness),
                    "sourness": clamp_rating(sourness),
                }
            )
    return responses


def add_invalid_examples(
    responses: list[dict[str, str | int]], identifier: str
) -> None:
    unknown = "UNKNOWN" if identifier == "sample_code" else "L999-S999"
    responses.extend(
        [
            {identifier: unknown, "liking": 6, "sweetness": 3, "sourness": 3},
            {identifier: unknown, "liking": "", "sweetness": "not-a-number", "sourness": 0},
        ]
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate plausible random CSV responses for the Lemon Lab analyzer."
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("generated-tasting-data.csv"),
        help="output CSV path (default: generated-tasting-data.csv)",
    )
    parser.add_argument("--testers", type=int, default=8, help="planned responses per formulation")
    parser.add_argument(
        "--response-rate",
        type=float,
        default=1.0,
        help="probability that each planned tester responds, from 0 to 1 (default: 1)",
    )
    parser.add_argument("--seed", type=int, help="random seed; omit for a new random seed")
    parser.add_argument("--range-percent", type=float, default=30, help="factor range around 100%%")
    parser.add_argument("--levels", type=int, default=5, help="odd number of factor levels")
    parser.add_argument(
        "--mapping",
        type=Path,
        help="planner preparation/code-key CSV; overrides range-percent and levels",
    )
    parser.add_argument(
        "--identifier",
        choices=("mixture_id", "sample_code"),
        default="mixture_id",
        help="formulation identifier written to the CSV",
    )
    parser.add_argument("--optimum-lemon", type=float, default=1.02, help="population lemon ideal")
    parser.add_argument("--optimum-sugar", type=float, default=1.08, help="population sugar ideal")
    parser.add_argument(
        "--keep-grid-order",
        action="store_true",
        help="do not randomize the order of output rows",
    )
    parser.add_argument(
        "--include-invalid-examples",
        action="store_true",
        help="append two deliberately invalid rows for testing validation errors",
    )
    parser.add_argument("--force", action="store_true", help="overwrite an existing output file")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if args.testers < 1:
        raise ValueError("testers must be a positive integer")
    if not 0 < args.response_rate <= 1:
        raise ValueError("response-rate must be greater than 0 and at most 1")
    if args.optimum_lemon < 0 or args.optimum_sugar < 0:
        raise ValueError("population optimum factors cannot be negative")
    if args.output.exists() and not args.force:
        raise FileExistsError(f"{args.output} already exists; pass --force to replace it")

    formulations = (
        formulations_from_mapping(args.mapping)
        if args.mapping
        else default_formulations(args.range_percent, args.levels)
    )
    seed = args.seed if args.seed is not None else secrets.randbits(32)
    rng = random.Random(seed)
    responses = generate_responses(
        formulations,
        testers=args.testers,
        response_rate=args.response_rate,
        optimum_lemon=args.optimum_lemon,
        optimum_sugar=args.optimum_sugar,
        identifier=args.identifier,
        rng=rng,
    )
    if not args.keep_grid_order:
        rng.shuffle(responses)
    if args.include_invalid_examples:
        add_invalid_examples(responses, args.identifier)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=[args.identifier, "liking", "sweetness", "sourness"],
        )
        writer.writeheader()
        writer.writerows(responses)

    print(
        f"Wrote {len(responses)} rows for {len(formulations)} formulations to {args.output} "
        f"(seed={seed})."
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (FileExistsError, OSError, ValueError) as error:
        print(f"error: {error}", file=sys.stderr)
        raise SystemExit(2) from error
