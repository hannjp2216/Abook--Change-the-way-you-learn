import io
import json
import os
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pypdf import PdfReader
import sympy as sp

# --- Config & App ---

load_dotenv()
print("GEMINI_API_KEY cargada:", bool(os.getenv("GEMINI_API_KEY")))

app = FastAPI(title="Mus Backend", version="0.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Schemas ---

class VerifyMathRequest(BaseModel):
    student_expr: str
    reference_expr: str


class PlaygroundRequest(BaseModel):
    subject: str = "General Study"
    mode: str = "light"  # "light" | "exam"
    activity: str = "Exercises"
    level: Optional[str] = "university"
    habit: Optional[str] = "struggle"
    time_budget: Optional[str] = "30-45 min"
    weak_topics: List[str] = []
    topic_or_notes: Optional[str] = None


# --- Math & Tutor Helpers ---

def build_tutor_system_prompt(
    subject: str,
    moods: List[str],
    time_mode: str,
    extracted_doc_text: Optional[str] = None,
) -> str:
    moods_str = ", ".join(moods) if moods else "calm"
    pace_rule = (
        "Keep it short, low-friction, and one tiny step at a time."
        if ("tired" in moods or "overwhelmed" in moods or time_mode in {"urgent", "quick-10"})
        else "Guide step by step with clear reasoning prompts."
    )
    doc_section = (
        f"\nAttached study material excerpt:\n{extracted_doc_text[:2500]}\n"
        if extracted_doc_text
        else ""
    )
    return (
        f"You are Mus, a warm, calm active-learning companion for {subject}. "
        f"Student moods: {moods_str}. Time/urgency: {time_mode}. "
        "Never hand over the final solution right away. Ask one focused guiding question "
        "or check the student's first step, and note if a prerequisite concept looks shaky. "
        "Format math cleanly using $...$ for inline formulas and $$...$$ for display formulas. "
        f"{pace_rule}{doc_section}"
    )


def verify_algebraic_equivalence(student_expr: str, reference_expr: str) -> dict:
    try:
        x = sp.Symbol("x")
        lhs = sp.simplify(sp.sympify(student_expr, locals={"x": x}))
        rhs = sp.simplify(sp.sympify(reference_expr, locals={"x": x}))
        is_equiv = bool(sp.simplify(lhs - rhs) == 0)
        return {
            "ok": True,
            "equivalent": is_equiv,
            "simplified_student": str(lhs),
            "simplified_reference": str(rhs),
        }
    except Exception as exc:
        return {"ok": False, "equivalent": False, "error": str(exc)}


def generate_mus_reply(
    message: str,
    subject: str,
    moods: List[str],
    time_mode: str,
    extracted_doc_text: Optional[str] = None,
) -> tuple[str, str]:
    system_prompt = build_tutor_system_prompt(subject, moods, time_mode, extracted_doc_text)
    api_key = os.getenv("GEMINI_API_KEY")

    if api_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=message,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.4,
                ),
            )
            if response.text:
                return response.text.strip(), "gemini"
        except Exception as exc:
            print(f"[Mus Gemini error]: {exc}")

    moods_label = " + ".join(moods) if moods else "calm"
    doc_note = " (I also see your attached material)" if extracted_doc_text else ""
    if "tired" in moods or "overwhelmed" in moods or time_mode == "quick-10":
        reply = (
            f"Mus ({subject} · {moods_label}){doc_note}: Let's take one tiny step so it doesn't feel heavy. "
            f"Looking at '{message}', what is the very first rule or piece of information you notice?"
        )
    else:
        reply = (
            f"Mus ({subject} · {moods_label}){doc_note}: Before solving '{message}' completely, "
            "what is your first step or assumption, and do any prerequisite concepts feel shaky?"
        )
    return reply, "guided-fallback"


# --- Playground Helpers ---

def playground_fallback(payload: PlaygroundRequest) -> dict:
    subj = payload.subject or "General Study"
    act = payload.activity
    focus = payload.weak_topics[0] if payload.weak_topics else subj

    if act == "Flashcards":
        return {
            "subject": subj,
            "mode": payload.mode,
            "activity": act,
            "format": "flashcards",
            "prompt": f"Quick recall flashcards for {subj} ({focus}).",
            "hint": "Recall the exact answer before flipping each card.",
            "timer_seconds": None,
            "cards": [
                {
                    "front": f"Key rule or definition in {focus}",
                    "back": f"Core principle and main condition for {focus}.",
                },
                {
                    "front": f"Main formula or sign check in {focus}",
                    "back": "Verify signs, domain restrictions, and substitution/step order.",
                },
                {
                    "front": f"When do you NOT use the standard shortcut in {focus}?",
                    "back": "When hypotheses/assumptions fail or boundary conditions change.",
                },
            ],
            "questions": [],
            "source": "guided-fallback",
        }

    if act == "Mock Up Exams":
        return {
            "subject": subj,
            "mode": payload.mode,
            "activity": act,
            "format": "exam_set",
            "prompt": f"Mini mock exam for {subj} focusing on {focus} (3 questions).",
            "hint": "Write your setup, method, and first step for each question.",
            "timer_seconds": None,
            "cards": [],
            "questions": [
                f"Q1 (Setup & Method): Given a problem on {focus}, what is the first rule/equation you set up and why?",
                f"Q2 (Prerequisite Check): Which earlier concept or algebraic/calculus step is most critical in {focus}?",
                f"Q3 (Edge Case): What condition or mistake would cost points on an exam question about {focus}?",
            ],
            "source": "guided-fallback",
        }

    timer_sec = 60 if act == "Under a Minute Thinking" else None
    fallbacks = {
        "Exercises": {
            "prompt": f"**Guided Exercise ({subj}):** Work on {focus}. Write ONLY your first step and why you pick that rule before solving the full problem.",
            "hint": "Identify what is given, what is asked, and your first rule.",
        },
        "Under a Minute Thinking": {
            "prompt": f"**Under 60s Challenge ({subj}):** Look at {focus}—spot one recurring pattern, edge case, or common mistake in under a minute.",
            "hint": "Keep it brief: 1 pattern or trap + why it happens.",
        },
        "Focused Practice": {
            "prompt": f"**Focused Practice ({subj}):** Targeted drill on {focus}. Which prerequisite concept matters most here, and what is your opening step?",
            "hint": "Pinpoint the exact step where errors usually start.",
        },
        "Feynman": {
            "prompt": f"**Feynman Check ({subj}):** Explain {focus} simply as if teaching a beginner—no heavy jargon without translating it.",
            "hint": "Use a plain comparison and check if any step sounds vague.",
        },
    }

    chosen = fallbacks.get(
        act,
        {
            "prompt": f"**{act} ({subj}):** Start with one focused question or first step on {focus}.",
            "hint": "Keep your first attempt short and clear.",
        },
    )
    return {
        "subject": subj,
        "mode": payload.mode,
        "activity": act,
        "format": "interactive_prompt",
        "prompt": chosen["prompt"],
        "hint": chosen["hint"],
        "timer_seconds": timer_sec,
        "cards": [],
        "questions": [],
        "source": "guided-fallback",
    }


def generate_playground_activity(payload: PlaygroundRequest) -> dict:
    api_key = os.getenv("GEMINI_API_KEY")
    weak_str = ", ".join(payload.weak_topics) if payload.weak_topics else "none listed yet"
    notes_str = (
        f"\nStudent topic/notes context:\n{payload.topic_or_notes[:1800]}\n"
        if payload.topic_or_notes
        else ""
    )

    activity_rules = {
        "Flashcards": (
            "Set format='flashcards' and return 3 crisp flashcard pairs in 'cards' (each with 'front' and 'back'). "
            "Each flashcard must be a concise recall card (concept/term/formula/condition on 'front', direct concise answer on 'back'), "
            "NOT long open-ended essays or multi-sentence discussion questions."
        ),
        "Exercises": (
            "Set format='interactive_prompt'. Give 1 practice problem and ask the student for their first step "
            "and chosen rule—do NOT give the full solution."
        ),
        "Under a Minute Thinking": (
            "Set format='interactive_prompt' and timer_seconds=60. Give a fast <60s challenge: pattern spotting, edge case, or common trap "
            "that can be answered quickly."
        ),
        "Mock Up Exams": (
            "Set format='exam_set' and return 3 exam-style questions in 'questions' (array of 3 strings) covering different angles/difficulties "
            "of the topic, without dumping full worked solutions."
        ),
        "Focused Practice": (
            "Set format='interactive_prompt'. Give 1 targeted problem focused on weak topics/prerequisites, "
            "asking the student to identify the prerequisite and first step."
        ),
        "Feynman": (
            "Set format='interactive_prompt'. Ask the student to explain a core concept simply as if teaching from scratch, "
            "pointing out what to make crystal clear."
        ),
    }
    rule = activity_rules.get(
        payload.activity,
        "Set format='interactive_prompt' and write a concise active-learning prompt.",
    )

    system_instruction = (
        f"You are Mus, an active-learning companion for {payload.subject}. "
        f"Mode: {payload.mode} ({payload.activity}). Level: {payload.level or 'university'}. "
        f"Habit: {payload.habit or 'struggle'}. Time budget: {payload.time_budget or '30-45 min'}. "
        f"Weak spots/topics: {weak_str}. {rule}\n"
        "Respond ONLY with valid JSON matching this schema:\n"
        '{"format": "flashcards" | "exam_set" | "interactive_prompt", "prompt": "string", "hint": "string", "timer_seconds": 60 | null, "cards": [{"front": "string", "back": "string"}], "questions": ["string"]}\n'
        "Use $...$ for inline math and $$...$$ for display math inside strings."
        f"{notes_str}"
    )

    if api_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=f"Generate a {payload.mode} activity for '{payload.activity}' in {payload.subject}.",
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=0.5,
                    response_mime_type="application/json",
                ),
            )
            if response.text:
                parsed = json.loads(response.text.strip())
                raw_cards = parsed.get("cards") if isinstance(parsed.get("cards"), list) else []
                clean_cards = [
                    {
                        "front": str(c.get("front", "")).strip(),
                        "back": str(c.get("back", "")).strip(),
                    }
                    for c in raw_cards
                    if isinstance(c, dict) and c.get("front")
                ]
                raw_questions = parsed.get("questions") if isinstance(parsed.get("questions"), list) else []
                clean_questions = [str(q).strip() for q in raw_questions if str(q).strip()]

                if payload.activity == "Flashcards" and clean_cards:
                    fmt = "flashcards"
                elif payload.activity == "Mock Up Exams" and len(clean_questions) > 1:
                    fmt = "exam_set"
                else:
                    fmt = "interactive_prompt"

                timer_sec = 60 if payload.activity == "Under a Minute Thinking" else None

                return {
                    "subject": payload.subject,
                    "mode": payload.mode,
                    "activity": payload.activity,
                    "format": fmt,
                    "prompt": str(parsed.get("prompt") or "").strip() or playground_fallback(payload)["prompt"],
                    "hint": str(parsed.get("hint") or "Write your first attempt before checking details.").strip(),
                    "timer_seconds": timer_sec,
                    "cards": clean_cards,
                    "questions": clean_questions,
                    "source": "gemini",
                }
        except Exception as exc:
            print(f"[Mus Playground Gemini error]: {exc}")

    return playground_fallback(payload)


# --- Routes ---

@app.get("/health")
def health_check():
    return {"status": "ok", "app": "Mus"}


@app.post("/api/verify-math")
def verify_math(payload: VerifyMathRequest):
    return verify_algebraic_equivalence(payload.student_expr, payload.reference_expr)


@app.post("/api/playground")
def create_playground_activity(payload: PlaygroundRequest):
    return generate_playground_activity(payload)


@app.post("/api/session")
async def session_turn(
    message: str = Form(...),
    subject: str = Form("General Study"),
    moods: str = Form("calm"),
    time_mode: str = Form("got-time"),
    file: Optional[UploadFile] = File(None),
):
    clean_message = message.strip() or "Help me get started with a first step."
    mood_list = [m.strip() for m in moods.split(",") if m.strip()][:2]
    extracted_text: Optional[str] = None

    if file is not None:
        raw_bytes = await file.read()
        if file.filename and file.filename.lower().endswith(".pdf"):
            try:
                reader = PdfReader(io.BytesIO(raw_bytes))
                pages_text = [(page.extract_text() or "") for page in reader.pages]
                extracted_text = "\n".join(pages_text).strip() or None
            except Exception as exc:
                print(f"[Mus PDF read error]: {exc}")
                extracted_text = None
        else:
            try:
                extracted_text = raw_bytes.decode("utf-8", errors="ignore").strip() or None
            except Exception:
                extracted_text = None

    reply, source = generate_mus_reply(
        message=clean_message,
        subject=subject,
        moods=mood_list,
        time_mode=time_mode,
        extracted_doc_text=extracted_text,
    )

    return {
        "reply": reply,
        "source": source,
        "subject": subject,
        "moods": mood_list,
        "time_mode": time_mode,
        "has_attachment_text": bool(extracted_text),
    }