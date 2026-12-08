import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Inline, Link, List, ListItem, Lozenge, SectionMessage, Spinner, Stack, Strong, Text
} from '@forge/react';
import { invoke } from '@forge/bridge';

// Show internal change-type codes as plain words ("queue-consumer" -> "queue consumer").
const plain = (types) => types.map(t => t.replace(/-/g, ' ')).join(', ');

function Incident({ m }) {
  return (
    <Box padding="space.150" backgroundColor="color.background.neutral">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance="removed">{m.id}</Lozenge>
          {m.kind === 'near-miss' ? <Lozenge appearance="moved">near miss</Lozenge> : null}
          {m.url ? <Link href={m.url} openNewTab>{m.title}</Link> : <Text>{m.title}</Text>}
        </Inline>
        <Text size="small">
          {m.date} · same kind of change: {plain(m.why.changeTypes)}
          {m.why.services.length ? ` · same service: ${m.why.services.join(', ')}` : ''}
        </Text>
        <List type="unordered">
          {m.lessons.map((l, i) => <ListItem key={i}><Text>{l}</Text></ListItem>)}
        </List>
        {m.runbooks?.length ? (
          <Text><Strong>Runbook: </Strong>
            {m.runbooks.map((r, i) => r.url ? <Link key={i} href={r.url} openNewTab>{r.title}</Link> : r.title)}
          </Text>) : null}
        {m.people?.length ? <Text><Strong>Ask: </Strong>{m.people.join(', ')}, who wrote this postmortem</Text> : null}
      </Stack>
    </Box>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => { invoke('check').then(setData).catch(e => setError(String(e))); }, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text>Checking past incidents…</Text></Inline>;

  if (data.quiet) {
    return (
      <SectionMessage appearance="success" title="No related past incidents">
        <Text>Never Again found nothing in your postmortems that matches this change. It stays quiet unless something is relevant.</Text>
      </SectionMessage>
    );
  }

  const addChecks = async () => {
    setSaving(true);
    const r = await invoke('guard', { ids: data.matches.map(m => m.id) });
    setSaving(false);
    setDone(r.message);
  };

  return (
    <Stack space="space.150">
      <SectionMessage appearance="warning" title={`This change looks like ${data.matches.length} past incident${data.matches.length > 1 ? 's' : ''}`}>
        <Text>Kind of change: {plain(data.types)}. Review these lessons before you ship.</Text>
      </SectionMessage>
      {data.matches.map(m => <Incident key={m.id} m={m} />)}
      {done
        ? <SectionMessage appearance="success"><Text>{done}</Text></SectionMessage>
        : <Button appearance="primary" isDisabled={saving} onClick={addChecks}>{saving ? 'Adding…' : 'Add guard checks to this issue'}</Button>}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
