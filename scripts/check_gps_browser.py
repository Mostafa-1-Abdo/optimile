"""Compatibility entry point for the current driver-only GPS browser acceptance.

The full product fixture exercises GPS permission, navigation progress,
driver links, optional tracking, and role separation without real data.
"""
from pathlib import Path
import argparse
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.check_product_ui import check

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--screenshots")
    args=parser.parse_args()
    check(args.screenshots)
