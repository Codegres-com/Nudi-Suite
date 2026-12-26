/** The converter script (public/x2t/x2t.js) defines `Module` on the worker. */
interface Module {
  onRuntimeInitialized: () => void;
  ccall: (...args: unknown[]) => void;
  FS: any;
}

interface Window {
  Module: Module;
}
