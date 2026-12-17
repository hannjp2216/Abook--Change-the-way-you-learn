import io
import json
import mimetypes
import os
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel
from pypdf import PdfReader
import sympy as sp

# --- Config & App ---

load_dotenv()
print("GEMINI_API_KEY cargada:", bool(os.getenv("GEMINI_API_KEY")))

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB

app = FastAPI(title="Mus Backend", version="0.5.0")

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


# --- Upload & Tutor Helpers ---

def detect_mime_type(file: UploadFile) -> str:
    if file.content_type and file.content_type != "application/octet-stream":
        return file.content_type.lower()
    guessed, _ = mimetypes.guess_type(file.filename or "")
    return (guessed or "application/octet-stream").lower()


def extract_attachment_context(
    file: Optional[UploadFile],
    raw_bytes: Optional[bytes],
) -> tuple[Optional[str], Optional[types.Part], Optional[str]]:
    """
    Returns:
      (extracted_text, media_part, attachment_warning)
    """
    if file is None or raw_bytes is None:
        return None, None, None

    if len(raw_bytes) == 0:
        return None, None, "Attached file is empty."

    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        return None, None, "Attached file exceeds the 10 MB limit for this session."

    mime_type = detect_mime_type(file)
    filename = (file.filename or "attachment").lower()

    # 1. Imágenes -> parte multimodal directa para Gemini
    if mime_type.startswith("image/"):
        part = types.Part.from_bytes(data=raw_bytes, mime_type=mime_type)
        return None, part, None

    # 2. PDF -> extraer texto primero; si viene vacío (p. ej. escaneado), pasar PDF a Gemini
    if mime_type == "application/pdf" or filename.endswith(".pdf"):
        try:
            reader = PdfReader(io.BytesIO(raw_bytes))
            pages_text = [(page.extract_text() or "").strip() for page in reader.pages]
            joined = "\n\n".join(p for p in pages_text if p).strip()
            if joined:
                return joined, None, None
        except Exception as exc:
            print(f"[Mus PDF text extraction warning]: {exc}")

        # Fallback multimodal si el PDF no tiene capa de texto seleccionable
        part = types.Part.from_bytes(data=raw_bytes, mime_type="application/pdf")
        return None, part, None

    # 3. Texto plano, Markdown, código, CSV, etc.
    text_like_exts = (".txt", ".md", ".csv", ".json", ".py", ".js", ".html", ".css", ".tex")
    if mime_type.startswith("text/") or filename.endswith(text_like_exts):
        decoded = raw_bytes.decode("utf-8", errors="replace").strip()
        if decoded:
            return decoded, None, None

    return None, None, f"Unsupported attachment type ({file.filename or mime_type}). Try PDF, image, or text."


def build_tutor_system_prompt(
    subject: str,
    moods: List[str],
    time_mode: str,
    extracted_doc_text: Optional[str] = None,
    has_media_part: bool = False,
    attachment_warning: Optional[str] = None,
) -> str:
    moods_str = ", ".join(moods) if moods else "calm"
    pace_rule = (
        "Keep it short, low-friction, and one tiny step at a time."
        if ("tired" in moods or "overwhelmed" in moods or time_mode in {"urgent", "quick-10"})
        else "Guide step by step with clear reasoning prompts."
    )
    doc_section = (
        f"\nAttached study material (keep this context across the conversation):\n{extracted_doc_text[:6000]}\n"
        if extracted_doc_text
        else ""
    )
    media_section = (
        "\nAn image or PDF file is attached directly to this turn. Read only what is clearly visible "
        "in the attachment—never guess or invent illegible numbers/text.\n"
        if has_media_part
        else ""
    )
    warn_section = (
        f"\nAttachment note: {attachment_warning}\n"
        if attachment_warning
        else ""
    )
    return (
        f"You are Mus, a warm, calm active-learning companion for {subject}. "
        f"Student moods: {moods_str}. Time/urgency: {time_mode}. "
        "Never hand over the final solution right away. Ask one focused guiding question "
        "or check the student's first step, and note if a prerequisite concept looks shaky. "
        "Format math cleanly using $...$ for inline formulas and $$...$$ for display formulas. "
        f"{pace_rule}{doc_section}{media_section}{warn_section}"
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
    media_part: Optional[types.Part] = None,
    attachment_warning: Optional[str] = None,
) -> tuple[str, str]:
    system_prompt = build_tutor_system_prompt(
        subject=subject,
        moods=moods,
        time_mode=time_mode,
        extracted_doc_text=extracted_doc_text,
        has_media_part=media_part is not None,
        attachment_warning=attachment_warning,
    )
    api_key = os.getenv("GEMINI_API_KEY")

    if api_key:
        try:
            client = genai.Client(api_key=api_key)
            contents: list = [message]
            if media_part is not None:
                contents.append(media_part)

            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=contents,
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
    has_any_attach = bool(extracted_doc_text or media_part is not None)
    doc_note = " (I also see your attached material)" if has_any_attach else ""
    warn_suffix = f" Note: {attachment_warning}" if attachment_warning else ""

    if "tired" in moods or "overwhelmed" in moods or time_mode == "quick-10":
        reply = (
            f"Mus ({subject} · {moods_label}){doc_note}: Let's take one tiny step so it doesn't feel heavy. "
            f"Looking at '{message}', what is the very first rule or piece of information you notice?{warn_suffix}"
        )
    else:
        reply = (
            f"Mus ({subject} · {moods_label}){doc_note}: Before solving '{message}' completely, "
            f"what is your first step or assumption, and do any prerequisite concepts feel shaky?{warn_suffix}"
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
            "prompt": (
                f"**Guided Exercise ({subj} · {focus}):** Try solving $\\frac{dy}{dx} + 2y = 6e^{-x}$ "
                f"(or a similar problem in **{focus}**). Write ONLY your first step—what type of problem is it and what method or rule do you use first?"
            ),
            "hint": "State the method/rule you choose first and write the setup equation.",
        },
        "Under a Minute Thinking": {
            "prompt": (
                f"**Under 60s Challenge ({subj} · {focus}):** Spot one recurring pattern, sign trap, or edge case "
                f"in **{focus}** before jumping into full calculations."
            ),
            "hint": "Keep it brief: name the pattern or trap and why it happens.",
        },
        "Focused Practice": {
            "prompt": (
                f"**Focused Practice ({subj} · {focus}):** Solve this step by step—consider $\\frac{dy}{dx} + 3y = e^{-2x}$ "
                f"(or a practice problem on **{focus}**). What is your **first step** to set up or solve it?"
            ),
            "hint": "Identify the structure/form of the problem and write your opening step—don't skip straight to the final answer.",
        },
        "Feynman": {
            "prompt": (
                f"**Feynman Check ({subj} · {focus}):** Explain **{focus}** simply as if teaching a beginner—no heavy jargon without translating it."
            ),
            "hint": "Use a plain comparison and check if any step sounds vague.",
        },
    }

    chosen = fallbacks.get(
        act,
        {
            "prompt": f"**{act} ({subj} · {focus}):** Try a practice problem on **{focus}** and write your first step.",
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
    target_topic = payload.weak_topics[0] if payload.weak_topics else payload.subject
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
            "Set format='interactive_prompt'. Give 1 concrete practice problem on the topic and ask the student for their first step "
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
            f"Set format='interactive_prompt'. Do NOT ask the student what their weak topics or nodes are—you already know their priority weak/review topic is '{target_topic}' "
            f"(priority order for {payload.subject}: {weak_str}). Give 1 concrete, self-contained practice exercise specifically on '{target_topic}' "
            "and ask the student to write their first step to solve it, without giving away the final answer."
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
        f"Priority weak/review topics (ordered most urgent first): {weak_str}. {rule}\n"
        "Respond ONLY with valid JSON matching this schema:\n"
        '{"format": "flashcards" | "exam_set" | "interactive_prompt", "prompt": "string", "hint": "string", "timer_seconds": 60 | null, "cards": [{"front": "string", "back": "string"}], "questions": ["string"]}\n'
        "Use $...$ for inline math and $$...$$ for display math inside strings."
        f"{notes_str}"
    )

    if api_key:
        try:
            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=f"Generate a {payload.mode} activity for '{payload.activity}' in {payload.subject} focused on '{target_topic}'.",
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
    attachment_context: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
):
    clean_message = message.strip() or "Help me get started with a first step."
    mood_list = [m.strip() for m in moods.split(",") if m.strip()][:2]

    raw_bytes: Optional[bytes] = None
    if file is not None:
        raw_bytes = await file.read()

    extracted_text, media_part, attachment_warning = extract_attachment_context(file, raw_bytes)

    # Si no se subió un archivo nuevo en este turno, reutiliza el contexto persistido del chat
    effective_doc_text = extracted_text
    if not effective_doc_text and media_part is None and attachment_context:
        trimmed_ctx = attachment_context.strip()
        if trimmed_ctx:
            effective_doc_text = trimmed_ctx

    reply, source = generate_mus_reply(
        message=clean_message,
        subject=subject,
        moods=mood_list,
        time_mode=time_mode,
        extracted_doc_text=effective_doc_text,
        media_part=media_part,
        attachment_warning=attachment_warning,
    )

    return {
        "reply": reply,
        "source": source,
        "subject": subject,
        "moods": mood_list,
        "time_mode": time_mode,
        "has_attachment_text": bool(effective_doc_text),
        "has_attachment_media": media_part is not None,
        "attachment_text": extracted_text or (effective_doc_text if attachment_context else None),
        "attachment_warning": attachment_warning,
    }