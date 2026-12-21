export function MeshBackground({ theme }: { theme: "dark" | "light" }) {
  return (
    <div aria-hidden="true" className={"mesh-gradient mesh-gradient--" + theme}>
      <span className="mesh-field" />
      <span className="mesh-field" />
      {theme === "dark" && <span className="mesh-field" />}
    </div>
  );
}
