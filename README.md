# Mus: your active learning companion

![Logo](Mus.jpeg)

An active learning companion designed to turn homework and AI assistance into genuine comprehension rather than passive answer-copying.

**Project developed for the Hack Rize 2026 track "AI in education"**

## Project overview

### The problem
Uploading an assignment into a general-purpose AI chatbot and getting a finished solution in seconds creates a false sense of accomplishment and learning. Over time, this erodes independent practice, especially when combined with limited study routines, unfamiliarity with effective study methods, and weak prerequisite foundations.

In places like Mexico and beyond, students also lose significant time to commuting, extracurricular commitments, work, and daily responsibilities. By the time they sit down to study, low energy and low motivation make "quick fixes" tempting—trapping them in a cycle of shortcuts instead of real mastery.

### How Mus works
Mus replaces instant answers with guided practice adapted to the student's mood, available time, study rhythm, and prerequisite gaps—accompanied by a white mouse mascot and a warm, calm notebook palette (`#ae0c3e`, `#afcca8`, `#f5eec3`, `#c7b299`, `#33211c`):

- **Onboarding & Study Profile:** Captures educational level (`level`), how the student uses Mus (main study source or extra study tool), self-study habits/rhythm (`habit`), available session time, and custom subjects or syllabus topics (with automatic pruning of removed subjects and persistence via `localStorage`).
- **Starting Page (Guided Session Chat):** Combines a chat workspace with controls above the composer for **Mood** (up to 2 moods at once, such as *calm*, *tired*, *overwhelmed*, *stressed*, *excited*, or *vigorized*), **Time / Urgency**, and **Folder / Subject**, plus file/note attachments (PDFs, images, and text/code files). A Socratic / reverse-Feynman tutor powered by Gemini guides reasoning step by step instead of dumping final answers.
- **Playground Mode:** Built for spare moments, weekends, or exam prep by subject, split into:
  - **Light Mode:** *Flashcards* (flip-card recall pairs), *Exercises* (guided practice), and *Under a Minute Thinking* (rapid challenges with a 60s timer).
  - **Exam Mode:** *Mock Up Exams* (3-question exam sets), *Focused Practice* (automatically pulls the student's priority *Gap* and *Review* nodes from the selected subject and generates a concrete exercise without asking the student to list their weak topics), and *Feynman* explanations.
- **Backpack:** Organizes active and past study chats by subject folder so students can easily reopen any thread.
- **Roadmaps & Skill Thermometer:** Tracks overall readiness percentage dynamically based on node weights (*Strong* = 100%, *Review* = 55%, *Gap* = 15%), surfaces prerequisite dependencies (*Prereq* / *Unlocks*), and lets students add new topics to any subject directly from the view.

### Current status & future vision
- **Current hackathon MVP:** Full working prototype combining a vanilla frontend (`index.html`, `style.css`, `app.js` with KaTeX math rendering and `localStorage` persistence) and a Python `FastAPI` backend integrating the Gemini API (`google-genai`), multimodal/PDF extraction (`pypdf`), and algebraic equivalence checking (`sympy`). Includes graceful local fallbacks if the API key or backend is offline.
- **Planned future expansions:**
  - **Syllabus scanning & weekly study routines:** Scan or upload course syllabi to structure topics, prerequisites, and balanced weekly study routines around real schedules and energy levels.
  - **Exam recovery in Playground:** A dedicated exam-recovery mode where students can bring graded exams and scores to practice specifically on the concepts and mistakes where they lost points.
  - **Curated academic library & course-informed knowledge:** Expand beyond generic prompts using a curated library of textbooks, virtual libraries, and optional student-submitted school exercises to build richer, subject-grounded study guidance over time (and explore specialized fine-tuning/adaptation once the pedagogical data pipeline is mature).
  - **Cloud accounts & richer Backpack:** Cross-device persistence, Notion-style notes and resource library in **Backpack**, subject-specific practice methods (e.g., electronics, calculus, design, programming), and a teacher view focused on real student effort history rather than raw chat transcripts.

## Architecture

- **Frontend:** Vanilla HTML, CSS, and JavaScript handling onboarding, navigation (*Starting Page*, *Playground*, *Backpack*, *Roadmaps*), multi-mood/context selection, KaTeX math rendering, `localStorage` state persistence, and `fetch()` requests to the backend.
- **Backend:** FastAPI server providing:
  - `GET /health` — Server health check.
  - `POST /api/session` — Guided tutoring turn with `subject`, `moods`, `time_mode`, `level`, `habit`, and multimodal/PDF/text attachment context persistence.
  - `POST /api/playground` — Generates structured JSON activities (*flashcards*, *exam_set*, *interactive_prompt* with optional 60s timer) tailored to the student's profile and prioritized weak nodes.
  - `POST /api/verify-math` — Algebraic equivalence verification using `SymPy`.

## How to run locally

1. **Clone the repository**
   ```bash
   git clone [https://github.com/](https://github.com/hannjp2216/Mus_active_learning_companion.git)
   cd Mus_active_learning_companion
