import { useState, type ReactNode } from 'react';
import { Bell, Settings } from 'lucide-react';
import {
  Button,
  DialogHost,
  Divider,
  Icon,
  Key,
  Kicker,
  Light,
  Panel,
  ProgressBar,
  Readout,
  Screen,
  Select,
  Slider,
  Slot,
  StatusTag,
  TextInput,
  Title,
  Toast,
  Toggle,
  Tooltip,
  requestDialog,
} from '@/components/ui';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <Kicker>{title}</Kicker>
      <div className="flex flex-wrap items-start gap-4">{children}</div>
      <Divider />
    </section>
  );
}

/** Dev-only (`?catalog`): every UI primitive in every state. */
export function Catalog() {
  const [on, setOn] = useState(true);
  const [volume, setVolume] = useState(60);
  const [lastDialog, setLastDialog] = useState('');

  return (
    <div className="min-h-screen bg-screen p-8 text-ink">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <Title>Catalogue des primitives</Title>

        <Section title="Panels">
          <Panel className="p-4">Default</Panel>
          <Panel elevated className="p-4">Elevated</Panel>
          <Panel variant="floating" arrow="top" className="p-4">Floating, flèche haut</Panel>
          <Panel variant="floating" arrow="bottom" className="p-4">Floating, flèche bas</Panel>
          <Panel variant="dev" className="h-20 w-48 p-4">Dev</Panel>
        </Section>

        <Section title="Texte">
          <Title as="h3" size="tipTitle">Titre d'infobulle</Title>
          <Kicker>Surtitre</Kicker>
          <Readout value="1 240" unit="/s" />
          <Readout value="12" tone="amber" />
          <Readout value="0" tone="red" />
          <Screen className="p-3">Écran</Screen>
        </Section>

        <Section title="Statut">
          <Light state="ok" label="OK" />
          <Light state="warn" label="Avertissement" />
          <Light state="error" label="Erreur" />
          <Light state="off" label="Éteint" />
          <StatusTag state="warn">Énergie faible</StatusTag>
          <StatusTag state="error">Réseau coupé</StatusTag>
          <div className="w-48"><ProgressBar value={0.6} label="Progression" /></div>
        </Section>

        <Section title="Boutons">
          <Button variant="primary">Primaire</Button>
          <Button variant="secondary">Secondaire</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="icon" aria-label="Réglages"><Icon icon={Settings} size={22} /></Button>
          <Button disabled>Désactivé</Button>
          <Key>Q</Key>
          <Key>Espace</Key>
        </Section>

        <Section title="Champs">
          <Toggle checked={on} onChange={setOn} label="Musique" />
          <Toggle checked={false} onChange={() => {}} label="Éteint" />
          <div className="w-64">
            <Slider value={volume} min={0} max={100} step={5} onChange={setVolume} label="Volume" format={(v) => `${v} %`} />
          </div>
          <Select defaultValue="b" aria-label="Choix">
            <option value="a">Option A</option>
            <option value="b">Option B</option>
          </Select>
          <TextInput placeholder="Nom de la partie" aria-label="Nom" />
        </Section>

        <Section title="Emplacements de construction">
          <Slot hotkey="1" state="idle" label="Idle" cost="12" art={<Icon icon={Bell} size={32} />} onSelect={() => {}} />
          <Slot hotkey="2" state="active" label="Actif" cost="12" art={<Icon icon={Bell} size={32} />} onSelect={() => {}} />
          <Slot hotkey="3" state="unaffordable" label="Trop cher" cost="999" art={<Icon icon={Bell} size={32} />} onSelect={() => {}} />
          <Slot hotkey="4" state="locked" label="Verrouillé" art={<Icon icon={Bell} size={32} />} onSelect={() => {}} />
        </Section>

        <Section title="Surcouches">
          <div className="pt-12">
            <Tooltip content="Infobulle au-dessus"><Button>Survol (haut)</Button></Tooltip>
          </div>
          <div className="pb-12">
            <Tooltip content="Infobulle en dessous" side="bottom"><Button>Survol (bas)</Button></Tooltip>
          </div>
          <Toast>Notification simple</Toast>
          <Toast onDismiss={() => {}}>Notification fermable</Toast>
          <Button onClick={() => void requestDialog({ title: 'Supprimer ?', body: 'Cette action est définitive.', confirmLabel: 'Supprimer', cancelLabel: 'Annuler', tone: 'danger' }).then((ok) => setLastDialog(`danger: ${ok}`))}>
            Dialogue danger
          </Button>
          <Button onClick={() => void requestDialog({ title: 'Information', body: 'Une alerte à bouton unique.', confirmLabel: 'Compris' }).then((ok) => setLastDialog(`alerte: ${ok}`))}>
            Dialogue alerte
          </Button>
          <span className="font-mono text-small text-ink-muted">{lastDialog}</span>
        </Section>
      </div>
      <DialogHost />
    </div>
  );
}
