# Generate all string matching questions

import subprocess
import sys
from pathlib import Path


BASE_DIR = Path(__file__).parent.resolve()

SCRIPTS = [
    "generate_order_questions.py",
    "generate_keyword_questions.py",
    "generate_hyphen_questions.py",
    "generate_top_observed_questions.py",
    "generate_observation_questions.py",
]


def main():
    # Check that all scripts exist before running anything
    for script in SCRIPTS:
        script_path = BASE_DIR / script

        if not script_path.is_file():
            print(f"Error: Script not found: {script_path}")
            sys.exit(1)

    # Run each script
    for index, script in enumerate(SCRIPTS, start=1):
        script_path = BASE_DIR / script

        print("\n" + "=" * 60, flush=True)
        print(f"[{index}/{len(SCRIPTS)}] Running {script}", flush=True)
        print("=" * 60, flush=True)

        try:
            subprocess.run(
                [sys.executable, str(script_path)],
                cwd=BASE_DIR,
                check=True,
            )

        except subprocess.CalledProcessError as error:
            print(f"\nError: {script} failed.")
            print("Question generation aborted.")
            sys.exit(error.returncode)

    print("\n" + "=" * 60)
    print("All question generators completed successfully!")
    print("=" * 60)


if __name__ == "__main__":
    main()