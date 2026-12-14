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
        <label htmlFor="skills" className="text-sm font-medium text-slate-700">
          Skills
        </label>
        <span className={`text-xs ${atLimit ? "text-amber-600" : "text-slate-500"}`}>
          {skills.length}/{max}
        </span>
      </div>

      {skills.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li
              key={skill}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-1 pl-3 pr-1 text-sm text-slate-700"
            >
              {skill}
              <button
                type="button"
                onClick={() => removeSkill(skill)}
                aria-label={`Remove ${skill}`}
                className="rounded-full px-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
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
        className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
      />
      {message && <p className="mt-1 text-sm text-amber-600">{message}</p>}
    </div>
  );
};

export default SkillsInput;
