import fitz  # PyMuPDF: High-performance PDF parsing
from docx import Document # python-docx: For reading Word files
import io

def extract_text_from_pdf(file_bytes: bytes) -> str:
    """
    Reads a PDF from memory and extracts all text content page by page.
    Using a stream avoids saving temporary files to disk.
    """
    text = ""
    # Open the PDF from the byte stream
    with fitz.open(stream=file_bytes, filetype="pdf") as doc:
        for page in doc:
            # Append text from each page to our result string
            text += page.get_text()
    return text

def extract_text_from_docx(file_bytes: bytes) -> str:
    """
    Reads a DOCX file from memory and extracts all text from paragraphs.
    """
    # Wrap the bytes in a BytesIO object to simulate a file on disk
    doc = Document(io.BytesIO(file_bytes))
    
    # Extract text from every paragraph and join with newlines
    return "\n".join([para.text for para in doc.paragraphs])
