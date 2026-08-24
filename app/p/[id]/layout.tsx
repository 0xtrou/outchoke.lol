/**
 * Thin server layout for the /p/[id] segment. Single-dynamic-param routes
 * rendering a client tree hit a dev-mode Turbopack bug (segment-explorer
 * client reference missing from the React Client Manifest); an explicit
 * server layout boundary here gives the segment a stable manifest entry.
 */
export default function PLayout({ children }: { children: React.ReactNode }) {
  return children;
}
