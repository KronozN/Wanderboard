export default function PlanNotes({ notes = [] }: { notes?: string[] }) {
  if (!notes.length) return null;
  return (
    <section>
      <h2>How this was planned</h2>
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </section>
  );
}
