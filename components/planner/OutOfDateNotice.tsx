/** Shown when a page has been open for hours. Reloading looks everything up again. */
export default function OutOfDateNotice() {
  return (
    <section className="adapt" aria-label="Out of date">
      <h2>This may be out of date</h2>
      <p>
        The forecast or place details were checked a while ago and may have
        changed.
      </p>
      <button className="go" onClick={() => location.reload()}>
        Check again
      </button>
    </section>
  );
}
