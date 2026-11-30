import type { Project, WidgetName } from '@/lib/types';
import { media } from '@/lib/media';
import ModalChart from './widgets/ModalChart';
import HarmonicChart from './widgets/HarmonicChart';
import GearTrain from './widgets/GearTrain';
import ShaftLoading from './widgets/ShaftLoading';
import BeforeAfter from './widgets/BeforeAfter';
import PressureTorque from './widgets/PressureTorque';
import Timeline from './widgets/Timeline';
import DataChart from './widgets/DataChart';

/* eslint-disable @typescript-eslint/no-explicit-any */
const img = (key: string) => { const m = media(key); return { src: m.src, srcSet: m.srcSet, w: m.width, h: m.height }; };

/** Maps a widget name in project JSON to a component, resolving image keys to URLs. */
export default function Widget({ name, project, chart }: { name: WidgetName; project: Project; chart?: string }) {
  const d = (project.data ?? {}) as any;
  switch (name) {
    case 'modal-chart':
      return <ModalChart modes={d.modes.map((m: any) => ({ ...m, ...img(m.img) }))} />;
    case 'harmonic-chart':
      return <HarmonicChart points={d.harmonic.map((p: any) => ({ ...p, ...img(p.img) }))} modes={d.modes} />;
    case 'gear-train':
      return <GearTrain stages={d.stages} />;
    case 'shaft-loading':
      return <ShaftLoading shafts={d.shafts} />;
    case 'before-after': {
      const b = d.beforeAfter;
      return <BeforeAfter before={{ ...img(b.before.src), ...b.before, src: img(b.before.src).src }} after={{ ...img(b.after.src), ...b.after, src: img(b.after.src).src }} source={b.source} />;
    }
    case 'pressure-torque':
      return <PressureTorque bore={d.bore} stroke={d.stroke} minBar={d.minBar} maxBar={d.maxBar} />;
    case 'data-chart':
      return chart && d.charts?.[chart] ? <DataChart spec={d.charts[chart]} /> : null;
    case 'timeline':
      return <Timeline items={d.timeline} />;
    default:
      return null;
  }
}
