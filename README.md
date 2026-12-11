# Mus: your active learning companion

An active learning companion designed to turn homework and AI assistance into genuine comprehension rather than passive answer-copying.

**Project developed into the Hack Rize 2026 track "AI in education"**

## Project overview

### The problem
Uploading an assignment into a general-purpose AI chatbot and getting a finished solution in seconds creates a false sense of accomplishment and learning. Over time, this erodes independent practice, especially when combined with limited study routines, unfamiliarity with effective study methods, and weak prerequisite foundations.

In places like Mexico and beyond, students also lose significant time to commuting, extracurricular commitments, work, and daily responsibilities. By the time they sit down to study, low energy and low motivation make "quick fixes" tempting—trapping them in a cycle of shortcuts instead of real mastery.

### How Mus works
Mus replaces instant answers with guided practice adapted to the student's mood, available time, study rhythm, and prerequisite gaps—accompanied by a white mouse mascot and a warm, calm notebook palette (`#ae0c3e`, `#afcca8`, `#f5eec3`, `#c7b299`, `#33211c`):

- **Onboarding & Study Profile:** Captures educational level, how the student uses Mus (main study source or extra study tool), self-study habits/rhythm, available session time, and subjects or syllabus topics.
- **Starting Page (Guided Session Chat):** Combines a chat workspace with controls above the composer for **Mood** (up to 2 moods at once, such as *calm*, *tired*, *overwhelmed*, *stressed*, *excited*, or *vigorized*), **Time / Urgency**, and **Folder / Subject**, plus file/note attachments. A Socratic / reverse-Feynman tutor guides reasoning step by step instead of dumping final answers.
- **Playground Mode:** Built for spare moments, weekends, or exam prep by subject, split into:
  - **Light Mode:** *Flashcards*, *Exercises*, and *Under a Minute Thinking* (rapid challenges, concept explanations, or pattern spotting).
  - **Exam Mode:** *Mock Up Exams*, *Focused Practice*, and *Feynman* explanations.
- **Backpack:** Organizes study chats by subject folder (with future expansion planned for notes, books, and learning resources).
- **Roadmaps & Skill Thermometer:** Tracks overall readiness and prerequisite node statuses (*Strong*, *Review*, *Gap*) to surface weak spots and future-course dependencies.

### Current status & future vision
- **Current hackathon progress:** The initial vanilla frontend skeleton (`index.html`, `style.css`, `app.js`) is set up in the repository; the Python (`FastAPI`) backend and live AI/PDF integration are next in line.
- **Planned future expansions:** Notion-style notes and resource library in **Backpack**, subject-specific practice methods (e.g., electronics, calculus, design, programming), deeper exam/study personalization, and a teacher view focused on real student effort history rather than raw chat transcripts.

## Architecture & modes

Mus separates a lightweight browser interface from a Python backend that will handle PDF ingestion, guided tutoring prompts, and prerequisite diagnostics:

- **Frontend:** Vanilla HTML, CSS, and JavaScript handling onboarding, navigation (*Starting Page*, *Playground*, *Backpack*, *Roadmaps*), multi-mood/context selection, and `fetch()` requests to the backend.
- **Backend (upcoming):** FastAPI server processing uploaded files/notes, managing guided tutoring sessions, and communicating with the AI model.

## How to navigate this repository

```text
Abook--Change-the-way-you-learn/
├── README.md
├── frontend/
│   ├── index.html       # Onboarding, chat session, Playground, Backpack, and Roadmaps views
│   ├── style.css        # Warm notebook styling and responsive layout
│   └── app.js           # Client-side state, mode switching, and upcoming fetch() backend calls
└── backend/
    ├── main.py          # Planned FastAPI server for session logic, PDFs, and AI calls
    └── requirements.txt # Planned Python dependencies (fastapi, uvicorn, pypdf, etc.)