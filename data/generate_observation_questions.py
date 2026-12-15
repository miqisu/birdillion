# Generate questions based on bird observation counts

import csv
from pathlib import Path


# Configuration
BASE_DIR = Path(__file__).parent.resolve()
INPUT_CSV = BASE_DIR / "birds.csv"

OUTPUT_DIR = BASE_DIR / "generated_questions"
ANSWERS_DIR = OUTPUT_DIR / "answers"

QUESTION_FILE = OUTPUT_DIR / "questions.csv"

MIN_ANSWERS = 30

OBSERVATION_RULES = [
    ("more", 500_000),
    ("less", 1_000),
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
            common_name = bird["commonName"].strip()
            scientific_name = bird["scientificName"].strip()

            if not common_name or not scientific_name:
                continue

            try:
                occurrences = int(bird["numberOfOccurrences"])

                if occurrences < 0:
                    raise ValueError("Negative occurrence count")

            except (ValueError, TypeError):
                print(f"Invalid occurrence count: {common_name}")
                continue

            key = scientific_name.casefold()

            # Keep the highest count if a species is duplicated
            if (
                key not in unique_birds
                or occurrences > unique_birds[key]["numberOfOccurrences"]
            ):
                unique_birds[key] = {
                    "commonName": common_name,
                    "scientificName": scientific_name,
                    "numberOfOccurrences": occurrences,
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
    skipped_questions = []
    total_answers = 0

    # Generate questions for each observation rule
    for comparison, threshold in OBSERVATION_RULES:

        question_key = f"observations_{comparison}_{threshold}"

        if comparison == "more":
            question = (
                f"Name a bird with more than "
                f"{threshold:,} observations on eBird"
            )

            matching_birds = [
                bird for bird in birds
                if bird["numberOfOccurrences"] > threshold
            ]

        elif comparison == "less":
            question = (
                f"Name a bird with fewer than "
                f"{threshold:,} observations on eBird"
            )

            matching_birds = [
                bird for bird in birds
                if bird["numberOfOccurrences"] < threshold
            ]

        else:
            raise ValueError(f"Invalid comparison: {comparison}")

        # Prevent duplicate questions
        if question_key in existing_question_keys:
            print(f"Question already exists: {question}")
            continue

        # Require more than 30 unique answers
        if len(matching_birds) <= MIN_ANSWERS:
            skipped_questions.append(
                (question, len(matching_birds))
            )
            continue

        # Sort from most observed to least observed
        matching_birds.sort(
            key=lambda bird: (
                -bird["numberOfOccurrences"],
                bird["scientificName"].casefold(),
            )
        )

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

    # Report skipped questions
    print("\nSkipped questions:")

    for question, count in skipped_questions:
        print(f"  {question}: {count} unique answers")

    # Print summary
    print("\nGeneration summary")
    print("-" * 40)
    print(f"Minimum required answers: {MIN_ANSWERS + 1}")
    print(f"Total unique birds: {len(birds)}")
    print(f"Existing questions: {len(existing_questions)}")
    print(f"New questions: {len(new_questions)}")
    print(f"Total questions: {len(existing_questions) + len(new_questions)}")
    print(f"Skipped questions: {len(skipped_questions)}")
    print(f"Total new accepted answers: {total_answers}")
    print(f"Questions: {QUESTION_FILE}")
    print(f"Answer keys: {ANSWERS_DIR}")


if __name__ == "__main__":
    generate_questions()