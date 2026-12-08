# Marketplace listing pack

**App name:** Never Again
**Tagline (max 80 characters):** Check every change against your postmortems so outages never repeat
**Hosting:** Cloud (Forge), Runs on Atlassian eligible
**Pricing:** Free
**Products:** Jira, Confluence
**Categories:** IT and helpdesk; Project management; Admin tools (choose the closest available)

## Summary (short description)

Never Again checks planned changes against your team's past incidents and postmortems, explains why they match, and turns the lessons into guard checks in Jira, Rovo and AI coding agents over MCP.

## Highlights

1. **See past incidents on every ticket.** The Jira panel shows the incidents a change resembles, why they match, their lessons and runbooks, and adds them as a checklist in one click.
2. **Built for AI agents.** A Rovo agent, a reusable Rovo skill, and MCP tools let coding agents check a change before they write it.
3. **Explainable and private.** Every match explains itself, it stays quiet when nothing applies, and it runs on Atlassian with no data leaving your site.

## Full description

Teams write good postmortems and rarely read them again. Never Again brings those lessons back at the moment of change.

- Postmortems stay as Confluence pages your team already edits.
- For any Jira issue, Rovo question or coding-agent request, Never Again finds related past incidents, by the type of change and the service it touches, and shows the lessons and linked runbooks.
- One click, or a confirmed Rovo request, adds the lessons to the issue as a checklist.
- Teamwork Graph links each postmortem to its runbook and its authors.
- All processing runs as the signed-in user. There are no outside AI calls, and nothing leaves your Atlassian site.

## Data and security answers (for the Privacy & Security tab)

- **Data accessed:** Jira issues (summary, description, labels, components, comments it creates), Confluence pages in the Never Again space, Teamwork Graph page relationships and contributors.
- **Data stored outside Atlassian:** none. No egress, no third-party services.
- **Data written:** a checklist comment and a label on Jira issues (on user action); one warning comment and a label on a new issue that clearly matches a past incident (automatic, runs as the app); postmortem pages saved from incidents or near misses (after the user confirms); demo Confluence pages and Jira issues (only when the user asks for demo setup).
- **Personal data:** contributor names from Teamwork Graph are shown to the user and not stored.
- **Scope justifications:**
  - `read:jira-work`: read the issue being checked.
  - `write:jira-work`: add guard-check comments and labels, and create demo tickets on request.
  - Confluence read and write scopes: read postmortems, and create demo pages on request.
  - `read:graph:*`: find runbooks and authors linked to postmortems.

## Privacy policy

Public URL: https://github.com/JainamShahhh/never-again/blob/main/docs/privacy.md

Logo: `docs/marketplace-assets/logo-144.png`. Banner: `docs/marketplace-assets/banner-1120x548.png`.

> **Never Again privacy policy**
>
> Never Again is a Forge app that runs entirely on Atlassian's platform. It processes Jira issues, Confluence pages and Teamwork Graph relationships only to show related past incidents to the signed-in user, and only with that user's permissions. It does not send data to any third party, does not use outside AI services, and does not store data outside your Atlassian site. It writes to your site only when a user asks it to: guard-check comments and labels on Jira issues, and demo content on request. Contact: https://github.com/JainamShahhh/never-again/issues
