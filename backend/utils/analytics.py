import re
from typing import Dict, List

# List of common filler words to track
FILLER_WORDS = [
    "um", "uh", "like", "you know", "basically", 
    "literally", "sort of", "kind of", "actually"
]

def analyze_filler_words(text: str) -> Dict[str, int]:
    """
    Counts occurrences of filler words in a given transcript.
    Returns a dictionary of counts.
    """
    counts = {}
    lower_text = text.lower()
    
    for word in FILLER_WORDS:
        # Use regex with word boundaries to avoid matching sub-words (e.g., 'like' in 'likely')
        pattern = rf"\b{re.escape(word)}\b"
        matches = re.findall(pattern, lower_text)
        if matches:
            counts[word] = len(matches)
            
    return counts

def get_filler_coaching_tip(counts: Dict[str, int]) -> str:
    """
    Generates a helpful tip based on filler word frequency.
    """
    total = sum(counts.values())
    if total == 0:
        return "Excellent! You spoke clearly without using significant filler words."
    
    top_filler = max(counts, key=counts.get)
    if total > 5:
        return f"Try to be more mindful of using '{top_filler}'. Pausing for a second is better than using a filler word."
    
    return "Good job, but watch out for occasional filler words like '{top_filler}'."
