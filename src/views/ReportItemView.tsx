import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  INTAKE_PROGRESS_STEPS,
  type IntakeProgressStep,
} from "../agents/intake";
import {
  AlertTriangleIcon,
  CheckIcon,
  CloseIcon,
  LockIcon,
  SparkSearchIcon,
  UploadCloudIcon,
} from "../components/Icons";
import {
  CAMPUS_LOCATIONS,
  CATEGORIES,
  PRESET_IMAGES,
} from "../domain/constants";
import { getPublicItemSummary } from "../domain/privacy";
import type {
  CampusLocation,
  Category,
  Item,
  ItemKind,
} from "../domain/types";
import { useDetective } from "../store/context";

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface FormErrors {
  title?: string;
  publicDescription?: string;
  occurredAt?: string;
  image?: string;
}

export function ReportItemView() {
  const { state, submitReport, setActiveTab, loadSampleData } = useDetective();

  const [kind, setKind] = useState<ItemKind>("lost");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("Bags/Wallets");
  const [publicDescription, setPublicDescription] = useState("");
  const [location, setLocation] = useState<CampusLocation>("Lecture Hall");
  const [occurredAtLocal, setOccurredAtLocal] = useState(() =>
    toLocalDateTimeInputValue(new Date()),
  );
  const [maxOccurredAtLocal, setMaxOccurredAtLocal] = useState(() =>
    toLocalDateTimeInputValue(new Date()),
  );

  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [customImageName, setCustomImageName] = useState<string>("");
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    PRESET_IMAGES[1].id,
  );
  const [isDragging, setIsDragging] = useState(false);

  const [pocketContents, setPocketContents] = useState("");
  const [stickersMarks, setStickersMarks] = useState("");
  const [serialDigits, setSerialDigits] = useState("");
  const [lockScreenHint, setLockScreenHint] = useState("");
  const [freeText, setFreeText] = useState("");

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeStep, setActiveStep] = useState<IntakeProgressStep | null>(
    null,
  );
  const [activeStepIndex, setActiveStepIndex] = useState<number>(-1);
  const [lastSubmitted, setLastSubmitted] = useState<{
    item: Item;
    newMatchesCount: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCategoryChange = (nextCategory: Category) => {
    setCategory(nextCategory);
    if (!customImageUrl) {
      const matchingPreset = PRESET_IMAGES.find(
        (p) => p.category === nextCategory,
      );
      if (matchingPreset) {
        setSelectedPresetId(matchingPreset.id);
      }
    }
  };

  const readImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrors((prev) => ({
        ...prev,
        image: "Please choose a valid image file (PNG, JPG, WebP, or SVG).",
      }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        image: "Image must be under 5 MB.",
      }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCustomImageUrl(reader.result);
        setCustomImageName(file.name);
        setErrors((prev) => ({ ...prev, image: undefined }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      readImageFile(file);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      readImageFile(file);
    }
  };

  const removeCustomImage = () => {
    setCustomImageUrl(null);
    setCustomImageName("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {};
    if (title.trim().length < 2) {
      nextErrors.title = "Please enter an item title (at least 2 characters).";
    }
    if (publicDescription.trim().length < 10) {
      nextErrors.publicDescription =
        "Please provide a short public description (at least 10 characters).";
    } else if (publicDescription.length > 300) {
      nextErrors.publicDescription =
        "Public description cannot exceed 300 characters.";
    }

    const parsedDate = new Date(occurredAtLocal);
    if (!occurredAtLocal || Number.isNaN(parsedDate.getTime())) {
      nextErrors.occurredAt = "Please select a valid date and time.";
    } else if (parsedDate.getTime() > Date.now() + 60_000) {
      nextErrors.occurredAt = "Date and time cannot be in the future.";
    }

    return nextErrors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    setLastSubmitted(null);

    const activePreset =
      PRESET_IMAGES.find((p) => p.id === selectedPresetId) ?? PRESET_IMAGES[0];

    try {
      const result = await submitReport(
        {
          kind,
          title: title.trim(),
          category,
          publicDescription: publicDescription.trim(),
          imageUrl: customImageUrl ?? activePreset.dataUrl,
          presetId: customImageUrl ? undefined : activePreset.id,
          declaredColors: customImageUrl ? undefined : [...activePreset.colors],
          location,
          occurredAt: new Date(occurredAtLocal).toISOString(),
          hiddenDetails: {
            pocketContents: pocketContents.trim() || undefined,
            stickersMarks: stickersMarks.trim() || undefined,
            serialDigits: serialDigits.trim() || undefined,
            lockScreenHint: lockScreenHint.trim() || undefined,
            freeText: freeText.trim(),
          },
        },
        (step, idx) => {
          setActiveStep(step);
          setActiveStepIndex(idx);
        },
      );

      setLastSubmitted(result);
      setTitle("");
      setPublicDescription("");
      setPocketContents("");
      setStickersMarks("");
      setSerialDigits("");
      setLockScreenHint("");
      setFreeText("");
      removeCustomImage();
      const nowStr = toLocalDateTimeInputValue(new Date());
      setOccurredAtLocal(nowStr);
      setMaxOccurredAtLocal(nowStr);
    } finally {
      setIsSubmitting(false);
      setActiveStep(null);
      setActiveStepIndex(-1);
    }
  };

  const verifiedItemIds = new Set<string>();
  for (const m of state.matches) {
    if (m.status === "verified") {
      verifiedItemIds.add(m.lostId);
      verifiedItemIds.add(m.foundId);
    }
  }

  return (
    <div className="view-grid view-grid--report">
      <section className="card" aria-labelledby="report-form-heading">
        <div className="card__header">
          <div>
            <h2 id="report-form-heading" className="card__title">
              Report a Lost or Found Item
            </h2>
            <p className="card__subtitle">
              Our Intake &amp; Vision Triage Agent extracts color, mark, and
              privacy tags automatically.
            </p>
          </div>

          <div
            className="segmented"
            role="group"
            aria-label="Report type"
          >
            <button
              type="button"
              className={`segmented__btn ${kind === "lost" ? "segmented__btn--active" : ""}`}
              aria-pressed={kind === "lost"}
              onClick={() => setKind("lost")}
            >
              Lost Item
            </button>
            <button
              type="button"
              className={`segmented__btn ${kind === "found" ? "segmented__btn--active" : ""}`}
              aria-pressed={kind === "found"}
              onClick={() => setKind("found")}
            >
              Found Item
            </button>
          </div>
        </div>

        <form className="form" onSubmit={handleSubmit} noValidate>
          <div className="form-row form-row--2col">
            <div className="field">
              <label className="field__label" htmlFor="item-title">
                Item Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="item-title"
                type="text"
                className={`input ${errors.title ? "input--error" : ""}`}
                placeholder="e.g., Black Backpack or Campus ID Card"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "err-title" : undefined}
                required
              />
              {errors.title && (
                <p id="err-title" className="field__error" role="alert">
                  {errors.title}
                </p>
              )}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="item-category">
                Category
              </label>
              <select
                id="item-category"
                className="input"
                value={category}
                onChange={(e) =>
                  handleCategoryChange(e.target.value as Category)
                }
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <div className="field__label-row">
              <label className="field__label" htmlFor="item-description">
                Public Description <span aria-hidden="true">*</span>
              </label>
              <span
                className={`char-counter ${publicDescription.length > 280 ? "char-counter--warn" : ""}`}
              >
                {publicDescription.length} / 300
              </span>
            </div>
            <textarea
              id="item-description"
              className={`input textarea ${errors.publicDescription ? "input--error" : ""}`}
              rows={3}
              maxLength={300}
              placeholder="Describe visible traits (color, brand, stickers, building spot). Avoid sharing private serial numbers or pocket contents here."
              value={publicDescription}
              onChange={(e) => setPublicDescription(e.target.value)}
              aria-invalid={Boolean(errors.publicDescription)}
              aria-describedby={
                errors.publicDescription ? "err-description" : undefined
              }
              required
            />
            {errors.publicDescription && (
              <p id="err-description" className="field__error" role="alert">
                {errors.publicDescription}
              </p>
            )}
          </div>

          <div className="form-row form-row--2col">
            <div className="field">
              <label className="field__label" htmlFor="item-location">
                Campus Location
              </label>
              <select
                id="item-location"
                className="input"
                value={location}
                onChange={(e) =>
                  setLocation(e.target.value as CampusLocation)
                }
              >
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="item-occurred-at">
                Date &amp; Time
              </label>
              <input
                id="item-occurred-at"
                type="datetime-local"
                className={`input ${errors.occurredAt ? "input--error" : ""}`}
                value={occurredAtLocal}
                max={maxOccurredAtLocal}
                onChange={(e) => setOccurredAtLocal(e.target.value)}
                aria-invalid={Boolean(errors.occurredAt)}
                aria-describedby={
                  errors.occurredAt ? "err-occurred-at" : undefined
                }
              />
              {errors.occurredAt && (
                <p id="err-occurred-at" className="field__error" role="alert">
                  {errors.occurredAt}
                </p>
              )}
            </div>
          </div>

          <div className="field">
            <span className="field__label">Item Photo or Preset Visual</span>

            {customImageUrl ? (
              <div className="upload-preview">
                <img
                  src={customImageUrl}
                  alt="Uploaded item preview"
                  className="upload-preview__img"
                />
                <div className="upload-preview__meta">
                  <strong>{customImageName || "Uploaded photo"}</strong>
                  <span className="muted-text">
                    Canvas 32×32 sampler will extract dominant colors.
                  </span>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={removeCustomImage}
                  >
                    <CloseIcon size={14} />
                    <span>Remove image</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div
                  className={`dropzone ${isDragging ? "dropzone--active" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                >
                  <input
                    ref={fileInputRef}
                    id="item-image-upload"
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={handleFileChange}
                  />
                  <label htmlFor="item-image-upload" className="dropzone__label">
                    <UploadCloudIcon size={24} />
                    <span>
                      <strong>Click to upload</strong> or drag and drop a photo
                    </span>
                    <span className="muted-text">
                      PNG, JPG, WebP, or SVG (max 5 MB)
                    </span>
                  </label>
                </div>

                {errors.image && (
                  <p className="field__error" role="alert">
                    {errors.image}
                  </p>
                )}

                <div className="preset-block">
                  <span className="preset-block__caption">
                    Or pick a campus preset illustration (uses declared colors):
                  </span>
                  <div
                    className="preset-grid"
                    role="radiogroup"
                    aria-label="Preset item illustrations"
                  >
                    {PRESET_IMAGES.map((preset) => {
                      const active = selectedPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`preset-card ${active ? "preset-card--active" : ""}`}
                          onClick={() => setSelectedPresetId(preset.id)}
                        >
                          <img
                            src={preset.dataUrl}
                            alt={preset.label}
                            className="preset-card__img"
                          />
                          <span className="preset-card__label">
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <fieldset className="private-fieldset">
            <legend className="private-fieldset__legend">
              <LockIcon size={15} />
              <span>Hidden Verification Details</span>
            </legend>
            <p className="private-fieldset__helper">
              Private. Only used to verify ownership. Never shown publicly.
            </p>

            <div className="form-row form-row--2col">
              <div className="field">
                <label className="field__label" htmlFor="hidden-pocket">
                  Pocket contents
                </label>
                <input
                  id="hidden-pocket"
                  type="text"
                  className="input"
                  placeholder="e.g., front pocket: blue pen and a library card"
                  value={pocketContents}
                  onChange={(e) => setPocketContents(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="hidden-marks">
                  Hidden stickers or marks
                </label>
                <input
                  id="hidden-marks"
                  type="text"
                  className="input"
                  placeholder="e.g., initials K.R. etched on bottom"
                  value={stickersMarks}
                  onChange={(e) => setStickersMarks(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="hidden-serial">
                  Serial or last digits
                </label>
                <input
                  id="hidden-serial"
                  type="text"
                  className="input"
                  placeholder="e.g., 4910"
                  value={serialDigits}
                  onChange={(e) => setSerialDigits(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="hidden-lock">
                  Lock-screen hint / wallpaper
                </label>
                <input
                  id="hidden-lock"
                  type="text"
                  className="input"
                  placeholder="e.g., mountain sunset photo"
                  value={lockScreenHint}
                  onChange={(e) => setLockScreenHint(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="hidden-freetext">
                Additional private notes
              </label>
              <textarea
                id="hidden-freetext"
                className="input textarea"
                rows={2}
                placeholder="Any other private detail only the true owner would know..."
                value={freeText}
                onChange={(e) => setFreeText(e.target.value)}
              />
            </div>
          </fieldset>

          {isSubmitting && (
            <div
              className="agent-progress"
              role="status"
              aria-live="polite"
            >
              <div className="agent-progress__header">
                <span className="spinner" aria-hidden="true" />
                <strong>Agent working…</strong>
                <span>{activeStep}</span>
              </div>
              <ol className="agent-progress__steps">
                {INTAKE_PROGRESS_STEPS.map((step, idx) => {
                  const done = idx < activeStepIndex;
                  const current = idx === activeStepIndex;
                  return (
                    <li
                      key={step}
                      className={`agent-step ${done ? "agent-step--done" : ""} ${current ? "agent-step--current" : ""}`}
                    >
                      {done ? <CheckIcon size={13} /> : <span>{idx + 1}</span>}
                      <span>{step}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Running Intake Agent…" : "Submit Report"}
            </button>
          </div>
        </form>

        {lastSubmitted && (
          <div className="intake-summary" role="region" aria-label="Intake result">
            <div className="intake-summary__header">
              <div className="intake-summary__title">
                <CheckIcon size={18} />
                <span>Intake Complete — Tags Extracted</span>
              </div>
              {lastSubmitted.item.tags.isSensitive && (
                <span className="badge badge--amber">
                  <LockIcon size={12} />
                  <span>Sensitive item</span>
                </span>
              )}
            </div>

            <div className="tag-row">
              <span className="tag">
                Category: {lastSubmitted.item.tags.category}
              </span>
              {lastSubmitted.item.tags.color.map((color) => (
                <span key={color} className="tag">
                  Color: {color}
                </span>
              ))}
              {lastSubmitted.item.tags.brand && (
                <span className="tag">
                  Brand: {lastSubmitted.item.tags.brand}
                </span>
              )}
              {!lastSubmitted.item.tags.isSensitive &&
                lastSubmitted.item.tags.stickersMarks.map((mark) => (
                  <span key={mark} className="tag">
                    Mark: {mark}
                  </span>
                ))}
              {!lastSubmitted.item.tags.isSensitive &&
                lastSubmitted.item.tags.visibleText.map((txt) => (
                  <span key={txt} className="tag">
                    Text: {txt}
                  </span>
                ))}
            </div>

            {lastSubmitted.item.tags.isSensitive && (
              <p className="muted-text">
                Privacy shield active:{" "}
                {lastSubmitted.item.tags.sensitivityReason ??
                  "Details masked on public listings until verified."}
              </p>
            )}

            <div className="intake-summary__cta">
              <button
                type="button"
                className="btn btn--accent btn--sm"
                onClick={() => setActiveTab("matches")}
              >
                <SparkSearchIcon size={15} />
                <span>
                  {lastSubmitted.newMatchesCount > 0
                    ? `View ${lastSubmitted.newMatchesCount} New Match${lastSubmitted.newMatchesCount > 1 ? "es" : ""}`
                    : "Check Detective Matches"}
                </span>
              </button>
            </div>
          </div>
        )}
      </section>

      <aside className="card" aria-labelledby="recent-reports-heading">
        <div className="card__header">
          <div>
            <h2 id="recent-reports-heading" className="card__title">
              Campus Intake Feed
            </h2>
            <p className="card__subtitle">
              Public-safe view. Sensitive cards and hidden details are masked.
            </p>
          </div>
        </div>

        {state.items.length === 0 ? (
          <div className="empty-state">
            <AlertTriangleIcon size={28} />
            <h3>No campus items reported yet</h3>
            <p>
              Submit a lost or found report on the left, or load sample campus
              data to explore how the Detective Crew works.
            </p>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={loadSampleData}
              disabled={state.sampleDataLoaded}
            >
              Load Sample Campus Data
            </button>
          </div>
        ) : (
          <ul className="feed-list">
            {state.items.map((item) => {
              const summary = getPublicItemSummary(
                item,
                verifiedItemIds.has(item.id),
              );
              return (
                <li key={item.id} className="feed-item">
                  <img
                    src={summary.imageUrl}
                    alt={summary.title}
                    className="feed-item__thumb"
                  />
                  <div className="feed-item__body">
                    <div className="feed-item__top">
                      <span
                        className={`badge ${summary.kind === "lost" ? "badge--red" : "badge--green"}`}
                      >
                        {summary.kind === "lost" ? "Lost" : "Found"}
                      </span>
                      <span className="badge badge--gray">
                        {summary.location}
                      </span>
                      {summary.isSensitive && (
                        <span className="badge badge--amber">
                          <LockIcon size={11} />
                          <span>Sensitive</span>
                        </span>
                      )}
                    </div>
                    <h3 className="feed-item__title">{summary.title}</h3>
                    <p className="feed-item__desc">
                      {summary.publicDescription}
                    </p>
                    <div className="feed-item__meta">
                      <span>{summary.category}</span>
                      <span>•</span>
                      <span>{summary.colors.join(", ")}</span>
                      <span>•</span>
                      <span>{summary.status}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
