import io
import os
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pypdf import PdfReader
import sympy as sp

load_dotenv()
print("GEMINI_API_KEY cargada:", bool(os.getenv("GEMINI_API_KEY")))

app = FastAPI(title="Mus Backend", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class VerifyMathRequest(BaseModel):
    student_expr: str
    reference_expr: str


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


@app.get("/health")
def health_check():
    return {"status": "ok", "app": "Mus"}


@app.post("/api/verify-math")
def verify_math(payload: VerifyMathRequest):
    return verify_algebraic_equivalence(payload.student_expr, payload.reference_expr)


@app.post("/api/session")
async def session_turn(
    message: str = Form(...),
    subject: str = Form("General Study"),
    moods: str = Form("calm"),
    time_mode: str = Form("got-time"),
    file: Optional[UploadFile] = File(None),
):
    mood_list = [m.strip() for m in moods.split(",") if m.strip()][:2]
    extracted_text: Optional[str] = None

    if file is not None:
        raw_bytes = await file.read()
        if file.filename and file.filename.lower().endswith(".pdf"):
            reader = PdfReader(io.BytesIO(raw_bytes))
            pages_text = [(page.extract_text() or "") for page in reader.pages]
            extracted_text = "\n".join(pages_text).strip() or None
        else:
            try:
                extracted_text = raw_bytes.decode("utf-8", errors="ignore").strip() or None
            except Exception:
                extracted_text = None

    reply, source = generate_mus_reply(
        message=message,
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