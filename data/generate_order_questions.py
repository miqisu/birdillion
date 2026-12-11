# Generate string matching questions for orders with over 30 unique bird species

import csv
from pathlib import Path
from collections import defaultdict


# Configuration
BASE_DIR = Path(__file__).parent.resolve()
INPUT_CSV = BASE_DIR / "birds.csv"

OUTPUT_DIR = BASE_DIR / "generated_questions"
ANSWERS_DIR = OUTPUT_DIR / "answers"

QUESTION_FILE = OUTPUT_DIR / "questions.csv"

MIN_ANSWERS = 30


def generate_questions():
    # Load birds and group them by order
    # Use scientific names as keys to prevent duplicate species
    birds_by_order = defaultdict(dict)

    with INPUT_CSV.open("r", encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)

        required_columns = {
            "commonName",
            "scientificName",
            "order",
            "numberOfOccurrences",
        }

        missing = required_columns - set(reader.fieldnames or [])

        if missing:
            raise ValueError(f"Missing CSV columns: {missing}")

        for bird in reader:
            order = bird["order"].strip()
            scientific_name = bird["scientificName"].strip()

            if not order or not scientific_name:
                continue

            birds_by_order[order][scientific_name.casefold()] = {
                "commonName": bird["commonName"],
                "scientificName": scientific_name,
                "numberOfOccurrences": bird["numberOfOccurrences"],
            }

    # Create output directories
    ANSWERS_DIR.mkdir(parents=True, exist_ok=True)

    # Remove old generated answer keys
    for old_file in ANSWERS_DIR.glob("q*.csv"):
        if old_file.stem[1:].isdigit():
            old_file.unlink()

    # Generate questions and answer keys
    questions = []
    skipped_orders = []
    total_answers = 0

    for order, unique_birds in sorted(birds_by_order.items()):
        birds = list(unique_birds.values())

        # Skip orders with 30 or fewer unique answers
        if len(birds) <= MIN_ANSWERS:
            skipped_orders.append((order, len(birds)))
            continue

        # Keep question numbering consecutive
        index = len(questions) + 1

        question = f"Name a bird in the order {order}"

        questions.append({
            "questionString": question
        })

        answer_file = ANSWERS_DIR / f"q{index}.csv"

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
            writer.writerows(birds)

        total_answers += len(birds)

        print(f"Generated q{index}: {order} ({len(birds)} answers)")

    # Write questions.csv
    with QUESTION_FILE.open(
        "w", encoding="utf-8", newline=""
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=["questionString"],
        )

        writer.writeheader()
        writer.writerows(questions)

    # Report skipped orders
    print("\nSkipped orders:")

    for order, count in skipped_orders:
        print(f"  {order}: {count} unique answers")

    # Print summary
    print("\nGeneration summary")
    print("-" * 40)
    print(f"Minimum required answers: {MIN_ANSWERS + 1}")
    print(f"Generated questions: {len(questions)}")
    print(f"Skipped orders: {len(skipped_orders)}")
    print(f"Total unique birds: {sum(map(len, birds_by_order.values()))}")
    print(f"Total accepted answers: {total_answers}")
    print(f"Questions: {QUESTION_FILE}")
    print(f"Answer keys: {ANSWERS_DIR}")


if __name__ == "__main__":
    generate_questions()