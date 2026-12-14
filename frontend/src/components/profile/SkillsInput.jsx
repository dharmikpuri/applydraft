import { useState } from "react";

// Chips for skills: Enter or comma adds, x removes. Duplicates (any case) and empty values are ignored.
const SkillsInput = ({ skills, onChange, max = 20 }) => {
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  const atLimit = skills.length >= max;

  const addSkills = (text) => {
    const next = [...skills];
    let skipped = false;

    for (const raw of text.split(",")) {
      const skill = raw.trim();
      if (!skill) continue;
      if (next.some((existing) => existing.toLowerCase() === skill.toLowerCase())) {
        skipped = true;
        continue;
      }
      if (next.length >= max) {
        setMessage(`You can add at most ${max} skills`);
        break;
      }
      next.push(skill);
    }

    if (skipped && next.length < max) setMessage("That skill is already in the list");
    if (next.length !== skills.length) onChange(next);
    setDraft("");
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" || event.key === ",") {
      // Enter would otherwise submit the whole profile form
      event.preventDefault();
      addSkills(draft);
    }
  };

  const handleChange = (event) => {
    setMessage("");
    setDraft(event.target.value);
  };

  const removeSkill = (skill) => {
    setMessage("");
    onChange(skills.filter((existing) => existing !== skill));
  };

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor="skills" className="text-sm font-medium text-ink-soft">
          Skills
        </label>
        <span className={`text-xs ${atLimit ? "text-amber-600" : "text-muted"}`}>
          {skills.length}/{max}
        </span>
      </div>

      {skills.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li
              key={skill}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-paper py-1 pl-3 pr-1 text-sm text-ink-soft"
            >
              {skill}
              <button
                type="button"
                onClick={() => removeSkill(skill)}
                aria-label={`Remove ${skill}`}
                className="rounded-full px-1.5 text-muted hover:bg-line hover:text-ink-soft"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        id="skills"
        value={draft}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => draft.trim() && addSkills(draft)}
        disabled={atLimit}
        placeholder={atLimit ? `Limit of ${max} skills reached` : "Type a skill and press Enter"}
        className="block w-full rounded-md border border-line-strong bg-white px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent disabled:bg-paper"
      />
      {message && <p className="mt-1 text-sm text-amber-600">{message}</p>}
    </div>
  );
};

export default SkillsInput;
