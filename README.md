# Abook--Change-the-way-you-learn

**Active Learning Notebook (A-book)** — an active learning agent designed to turn homework and AI assistance into genuine comprehension rather than passive answer-copying.

## Project overview

### The problem
Uploading an assignment into a general-purpose AI chatbot and getting a finished solution in seconds creates a false sense of accomplishment and learning. Over time, this erodes independent practice, especially when combined with limited study routines, unfamiliarity with effective study methods, and weak prerequisite foundations.

In places like Mexico and beyond, students also lose significant time to commuting, extracurricular commitments, work, and daily responsibilities. By the time they sit down to study, low energy and low motivation make "quick fixes" tempting—trapping them in a cycle of shortcuts instead of real mastery.

### How A-book works
A-book replaces instant answers with guided practice tailored to the student's time, energy level, and prerequisite gaps:

- **Guided Assignment / Session Mode:** Upload a PDF, note, or problem. Instead of handing over the final solution, a Socratic / reverse-Feynman tutor guides your reasoning and diagnoses whether a roadblock comes from a new concept or a shaky prerequisite (such as algebra, calculus, trigonometry, or fractions), including a low-energy short mode for tired days.
- **Playground Mode:** A flexible space for free exploration and review with two intensities: **Light** (low-friction review or curiosity) and **Intensive** (focused exam prep and practice).
- **Prerequisite Map & Projection:** A traffic-light prerequisite graph that highlights weak spots and shows which current topics are critical for future courses.

## Architecture & modes

A-book separates a lightweight browser interface from a Python backend that handles PDF ingestion and guided tutoring prompts:

- **Frontend:** Vanilla HTML, CSS, and JavaScript handling the chat interface, session modes, prerequisite map view, and `fetch()` requests to the backend.
- **Backend:** FastAPI server processing uploaded PDFs, managing study session logic, and communicating with the AI model.

## How to navigate this repository

```text
Abook--Change-the-way-you-learn/
├── README.md
├── frontend/
│   ├── index.html       # Main interface (chat, session modes, prerequisite graph)
│   ├── style.css        # Visual styling
│   └── app.js           # UI state logic and backend API calls via fetch()
└── backend/
    ├── main.py          # FastAPI server handling PDF parsing and AI interactions
    └── requirements.txt # Python dependencies (fastapi, uvicorn, pypdf, etc.)



