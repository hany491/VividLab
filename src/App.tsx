import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { revealItemInDir } from '@tauri-apps/plugin-opener';
import { Image, Wand2, Download, RotateCcw, Sparkles, FolderOpen } from 'lucide-react';
import { useMemo, useState } from 'react';

type Preset = 'natural' | 'cinematic' | 'vivid' | 'mono' | 'dream';

type Params = {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  sharpen: number;
  preset: Preset;
};

const defaultParams: Params = {
  brightness: 0,
  contrast: 0,
  saturation: 1,
  blur: 0,
  sharpen: 0,
  preset: 'natural',
};

const presets: { key: Preset; label: string; hint: string }[] = [
  { key: 'natural', label: 'Natural', hint: 'Clean balanced correction' },
  { key: 'cinematic', label: 'Cinematic', hint: 'High contrast film mood' },
  { key: 'vivid', label: 'Vivid Pop', hint: 'Color-rich smart punch' },
  { key: 'mono', label: 'Mono Noir', hint: 'Elegant black and white' },
  { key: 'dream', label: 'Dream Glow', hint: 'Soft premium glow' },
];

function imageUrl(path: string) {
  return `asset://localhost/${encodeURIComponent(path)}`;
}

export default function App() {
  const [sourcePath, setSourcePath] = useState<string>('');
  const [previewPath, setPreviewPath] = useState<string>('');
  const [exportedPath, setExportedPath] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useState<Params>(defaultParams);

  const hasImage = Boolean(sourcePath);
  const previewSrc = useMemo(() => (previewPath ? imageUrl(previewPath) + `?v=${Date.now()}` : ''), [previewPath]);

  async function pickImage() {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff'] }],
    });
    if (!selected || Array.isArray(selected)) return;
    setSourcePath(selected);
    setPreviewPath(selected);
    setExportedPath('');
  }

  async function process(next: Params = params) {
    if (!sourcePath) return;
    setBusy(true);
    try {
      const result = await invoke<string>('process_image', { inputPath: sourcePath, params: next });
      setPreviewPath(result);
      setExportedPath('');
    } finally {
      setBusy(false);
    }
  }

  async function update<K extends keyof Params>(key: K, value: Params[K]) {
    const next = { ...params, [key]: value };
    setParams(next);
    await process(next);
  }

  async function exportImage() {
    if (!previewPath) return;
    const target = await save({
      defaultPath: 'vividlab-export.png',
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    });
    if (!target) return;
    setBusy(true);
    try {
      await invoke<string>('export_image', { inputPath: previewPath, outputPath: target });
      setExportedPath(target);
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setParams(defaultParams);
    setPreviewPath(sourcePath);
    setExportedPath('');
  }

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="logo"><Sparkles size={22}/></div><div><h1>VividLab</h1><p>Smart Image Studio</p></div></div>
        <button className="primary" onClick={pickImage}><FolderOpen size={18}/> Open image</button>
        <button className="secondary" onClick={exportImage} disabled={!previewPath || busy}><Download size={18}/> Export PNG</button>
        <button className="ghost" onClick={reset} disabled={!hasImage || busy}><RotateCcw size={18}/> Reset</button>

        <section className="panel"><h2><Wand2 size={17}/> Presets</h2><div className="presetGrid">
          {presets.map(p => <button key={p.key} className={params.preset === p.key ? 'preset active' : 'preset'} disabled={!hasImage || busy} onClick={() => update('preset', p.key)}><b>{p.label}</b><span>{p.hint}</span></button>)}
        </div></section>

        <section className="panel"><h2>Adjustments</h2>
          <Slider label="Brightness" min={-80} max={80} step={1} value={params.brightness} disabled={!hasImage || busy} onChange={v => update('brightness', v)} />
          <Slider label="Contrast" min={-80} max={80} step={1} value={params.contrast} disabled={!hasImage || busy} onChange={v => update('contrast', v)} />
          <Slider label="Saturation" min={0} max={2.5} step={0.05} value={params.saturation} disabled={!hasImage || busy} onChange={v => update('saturation', v)} />
          <Slider label="Blur" min={0} max={8} step={0.2} value={params.blur} disabled={!hasImage || busy} onChange={v => update('blur', v)} />
          <Slider label="Sharpen" min={0} max={5} step={0.1} value={params.sharpen} disabled={!hasImage || busy} onChange={v => update('sharpen', v)} />
        </section>
      </aside>

      <section className="workspace">
        <div className="topbar"><span>{busy ? 'Processing...' : hasImage ? 'Ready' : 'Open an image to begin'}</span>{exportedPath && <button onClick={() => revealItemInDir(exportedPath)}>Show exported file</button>}</div>
        <div className="canvasWrap">
          {previewSrc ? <img className="preview" src={previewSrc} alt="Processed preview"/> : <div className="empty"><Image size={72}/><h2>Create something vivid</h2><p>Open a photo, apply smart presets, refine with sliders, and export.</p></div>}
        </div>
      </section>
    </main>
  );
}

function Slider(props: { label: string; min: number; max: number; step: number; value: number; disabled: boolean; onChange: (v: number) => void }) {
  return <label className="slider"><div><span>{props.label}</span><code>{Number(props.value).toFixed(props.step < 1 ? 2 : 0)}</code></div><input type="range" min={props.min} max={props.max} step={props.step} value={props.value} disabled={props.disabled} onChange={e => props.onChange(Number(e.target.value))}/></label>;
}
