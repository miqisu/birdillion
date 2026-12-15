# Generate a question based on the number of hyphens in bird names

import csv
from pathlib import Path


# Configuration
BASE_DIR = Path(__file__).parent.resolve()
INPUT_CSV = BASE_DIR / "birds.csv"

OUTPUT_DIR = BASE_DIR / "generated_questions"
ANSWERS_DIR = OUTPUT_DIR / "answers"

QUESTION_FILE = OUTPUT_DIR / "questions.csv"

MIN_ANSWERS = 30
MIN_HYPHENS = 2

QUESTION = "Name a bird with at least two hyphens in its name"


def generate_questions():
    # Load birds and deduplicate by scientific name
    unique_birds = {}

    with INPUT_CSV.open("r", encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)

        required_columns = {
            "commonName",
            "scientificName",
            "numberOfOccurrences",
        }

        missing = required_columns - set(reader.fieldnames or [])

        if missing:
            raise ValueError(f"Missing CSV columns: {missing}")

        for bird in reader:
            common_name = bird["commonName"].strip()
            scientific_name = bird["scientificName"].strip()

            if not common_name or not scientific_name:
                continue

            unique_birds[scientific_name.casefold()] = {
                "commonName": common_name,
                "scientificName": scientific_name,
                "numberOfOccurrences": bird["numberOfOccurrences"],
            }

    # Find birds with at least MIN_HYPHENS hyphens (2)
    matching_birds = [
        bird for bird in unique_birds.values()
        if bird["commonName"].count("-") >= MIN_HYPHENS
    ]

    print(f"Found {len(matching_birds)} matching birds.")

    # Require more than 30 unique answers
    if len(matching_birds) <= MIN_ANSWERS:
        print(
            f"Question skipped: requires more than "
            f"{MIN_ANSWERS} unique answers."
        )
        return

    # Create output directories
    ANSWERS_DIR.mkdir(parents=True, exist_ok=True)

    # Load existing questions
    existing_questions = []

    if QUESTION_FILE.exists():
        with QUESTION_FILE.open(
            "r", encoding="utf-8-sig", newline=""
        ) as file:
            reader = csv.DictReader(file)
            existing_questions = list(reader)

    existing_question_keys = {
        question["questionKey"].casefold()
        for question in existing_questions
    }

    question_key = f"hyphen_min_{MIN_HYPHENS}"

    # Prevent duplicate questions
    if question_key in existing_question_keys:
        print("Question already exists. Skipping.")
        return

    # Continue numbering from existing questions
    next_index = len(existing_questions) + 1

    # Create the answer key
    answer_file = ANSWERS_DIR / f"q{next_index}.csv"

    with answer_file.open(
        "w", encoding="utf-8", newline=""
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=[
                "commonName",
                "scientificName",
                "numberOfOccurrences",
            ],
        )

        writer.writeheader()
        writer.writerows(matching_birds)

    # Append the question to questions.csv
    write_header = (
        not QUESTION_FILE.exists()
        or QUESTION_FILE.stat().st_size == 0
    )

    with QUESTION_FILE.open(
        "a", encoding="utf-8", newline=""
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=["questionKey", "questionString"],
        )

        if write_header:
            writer.writeheader()

        writer.writerow({
            "questionKey": question_key,
            "questionString": QUESTION,
        })

    # Print summary
    print("\nGeneration summary")
    print("-" * 40)
    print(f"Generated q{next_index}: {QUESTION}")
    print(f"Accepted answers: {len(matching_birds)}")
    print(f"Total questions: {len(existing_questions) + 1}")
    print(f"Questions: {QUESTION_FILE}")
    print(f"Answer key: {answer_file}")


if __name__ == "__main__":
    generate_questions()