
import csv
from pathlib import Path
from collections import defaultdict


# Configuration
BASE_DIR = Path(__file__).parent.resolve()
INPUT_CSV = BASE_DIR / "birds.csv"

OUTPUT_DIR = BASE_DIR / "generated_questions"
ANSWERS_DIR = OUTPUT_DIR / "answers"

QUESTION_FILE = OUTPUT_DIR / "questions.csv"


def generate_questions():
    # Load birds and group them by order
    birds_by_order = defaultdict(list)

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

            if not order:
                continue

            birds_by_order[order].append({
                "commonName": bird["commonName"],
                "scientificName": bird["scientificName"],
                "numberOfOccurrences": bird["numberOfOccurrences"],
            })

    # Create output directories
    ANSWERS_DIR.mkdir(parents=True, exist_ok=True)

    # Generate questions and answer keys
    questions = []

    for index, (order, birds) in enumerate(
        sorted(birds_by_order.items()), start=1
    ):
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

    print(f"Generated {len(questions)} questions.")
    print(f"Total birds: {sum(map(len, birds_by_order.values()))}")
    print(f"Questions: {QUESTION_FILE}")
    print(f"Answer keys: {ANSWERS_DIR}")


if __name__ == "__main__":
    generate_questions()
