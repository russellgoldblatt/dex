const RATINGS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

export interface LogDefaults {
  rating: number | null;
  consumedOn: string | null;
  review: string | null;
  spoilers: boolean;
  repeat: boolean;
  tags: string[];
}

/** The fields of the log form, used for both creating and editing a log. */
export function LogFields({ defaults }: { defaults?: LogDefaults }) {
  return (
    <>
      <label>
        Rating
        <select name="rating" defaultValue={defaults?.rating?.toString() ?? ""} style={{ display: "block" }}>
          <option value="">No rating</option>
          {RATINGS.map((n) => (
            <option key={n} value={n}>
              {n / 2} / 5
            </option>
          ))}
        </select>
      </label>

      <label>
        Date (optional)
        <input type="date" name="consumedOn" defaultValue={defaults?.consumedOn ?? ""} style={{ display: "block" }} />
      </label>

      <label>
        Review (optional)
        <textarea
          name="review"
          rows={5}
          maxLength={5000}
          defaultValue={defaults?.review ?? ""}
          style={{ display: "block", width: "100%" }}
        />
      </label>

      <label>
        <input type="checkbox" name="spoilers" defaultChecked={defaults?.spoilers ?? false} /> Contains spoilers
      </label>
      <label>
        <input type="checkbox" name="repeat" defaultChecked={defaults?.repeat ?? false} /> Rewatch / reread / relisten
      </label>

      <label>
        Tags (comma separated)
        <input name="tags" defaultValue={defaults?.tags.join(", ") ?? ""} style={{ display: "block", width: "100%" }} />
      </label>
    </>
  );
}
