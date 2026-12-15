# Generate questions based on keywords in bird common names

import csv
from pathlib import Path

# Configuration
BASE_DIR = Path(__file__).parent.resolve()
INPUT_CSV = BASE_DIR / "birds.csv"

OUTPUT_DIR = BASE_DIR / "generated_questions"
ANSWERS_DIR = OUTPUT_DIR / "answers"

QUESTION_FILE = OUTPUT_DIR / "questions.csv"

MIN_ANSWERS = 30

KEYWORDS = [
    "black",
    "brown",
    "white",
    "red",
    "blue",
    "green",
    "yellow",
    "gray",
    "gold",
    "orange",
    "purple",
    "chestnut",
    "rufous",
    "olive",
    "spotted",
    "crested",
    "crowned",
    "masked",
    "banded",
    "collared",
    "tailed",
    "great",
    "lesser",
    "little",
    "common",
    "short",
    "long"
]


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
            scientific_name = bird["scientificName"].strip()
            common_name = bird["commonName"].strip()

            if not scientific_name or not common_name:
                continue

            unique_birds[scientific_name.casefold()] = {
                "commonName": common_name,
                "scientificName": scientific_name,
                "numberOfOccurrences": bird["numberOfOccurrences"],
            }

    birds = list(unique_birds.values())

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

    # Continue numbering from existing questions
    next_index = len(existing_questions) + 1

    new_questions = []
    skipped_keywords = []
    duplicate_keywords = []
    total_answers = 0

    # Generate questions for each keyword
    for keyword in KEYWORDS:
        keyword = keyword.strip().lower()

        if not keyword:
            continue

        question_key = f"keyword_{keyword.casefold()}"
        question = f'Name a bird with "{keyword}" in its name'

        # Skip questions that already exist
        if question_key in existing_question_keys:
            duplicate_keywords.append(keyword)
            continue

        # Find birds containing the keyword
        matching_birds = [
            bird for bird in birds
            if keyword.casefold() in bird["commonName"].casefold()
        ]

        # Require more than 30 unique answers
        if len(matching_birds) <= MIN_ANSWERS:
            skipped_keywords.append(
                (keyword, len(matching_birds))
            )
            continue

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

        # Register the new question
        new_questions.append({
            "questionKey": question_key,
            "questionString": question,
        })

        existing_question_keys.add(question_key)

        total_answers += len(matching_birds)

        print(
            f"Generated q{next_index}: "
            f"{question} ({len(matching_birds)} answers)"
        )

        next_index += 1

    # Append new questions to questions.csv
    if new_questions:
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

            writer.writerows(new_questions)

    # Report skipped keywords
    print("\nSkipped keywords (insufficient answers):")

    for keyword, count in skipped_keywords:
        print(f"  {keyword}: {count} unique answers")

    print("\nSkipped keywords (already exist):")

    for keyword in duplicate_keywords:
        print(f"  {keyword}")

    # Print summary
    print("\nGeneration summary")
    print("-" * 40)
    print(f"Minimum required answers: {MIN_ANSWERS + 1}")
    print(f"Existing questions: {len(existing_questions)}")
    print(f"New questions: {len(new_questions)}")
    print(f"Total questions: {len(existing_questions) + len(new_questions)}")
    print(f"Skipped keywords: {len(skipped_keywords)}")
    print(f"Duplicate questions: {len(duplicate_keywords)}")
    print(f"Total new accepted answers: {total_answers}")
    print(f"Questions: {QUESTION_FILE}")
    print(f"Answer keys: {ANSWERS_DIR}")


if __name__ == "__main__":
    generate_questions()