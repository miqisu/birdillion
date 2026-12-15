# Generate a question based on the most observed bird species

import csv
from pathlib import Path


# Configuration
BASE_DIR = Path(__file__).parent.resolve()
INPUT_CSV = BASE_DIR / "birds.csv"

OUTPUT_DIR = BASE_DIR / "generated_questions"
ANSWERS_DIR = OUTPUT_DIR / "answers"

QUESTION_FILE = OUTPUT_DIR / "questions.csv"

MIN_ANSWERS = 30
TOP_N = 500

QUESTION = (
    f"Name a bird that is in the top {TOP_N} "
    "most observed species on eBird"
)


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
            except (ValueError, TypeError):
                print(f"Invalid occurrence count: {common_name}")
                continue

            key = scientific_name.casefold()

            # Keep the highest occurrence count if duplicated
            if (
                key not in unique_birds
                or occurrences > unique_birds[key]["numberOfOccurrences"]
            ):
                unique_birds[key] = {
                    "commonName": common_name,
                    "scientificName": scientific_name,
                    "numberOfOccurrences": occurrences,
                }

    # Sort birds from most observed to least observed
    sorted_birds = sorted(
        unique_birds.values(),
        key=lambda bird: (
            -bird["numberOfOccurrences"],
            bird["scientificName"].casefold(),
        ),
    )

    # Select the top N species
    matching_birds = sorted_birds[:TOP_N]

    print(f"Found {len(unique_birds)} unique bird species.")
    print(f"Selected {len(matching_birds)} most observed species.")

    # Require more than 30 unique answers
    if len(matching_birds) <= MIN_ANSWERS:
        print(
            f"Question skipped: requires more than "
            f"{MIN_ANSWERS} unique answers."
        )
        return

    # Ensure there are enough species for the requested ranking
    if len(matching_birds) < TOP_N:
        print(f"Question skipped: fewer than {TOP_N} species available.")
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

    question_key = f"observations_top_{TOP_N}"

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

    # Display the observation count boundaries
    most_observed = matching_birds[0]
    least_observed = matching_birds[-1]

    print("\nObservation count boundaries:")
    print(
        f"Rank 1: {most_observed['commonName']} "
        f"({most_observed['numberOfOccurrences']:,} observations)"
    )
    print(
        f"Rank {TOP_N}: {least_observed['commonName']} "
        f"({least_observed['numberOfOccurrences']:,} observations)"
    )


if __name__ == "__main__":
    generate_questions()