// Read-only git information for the Inchstone board. Every call uses execFile with a
// fixed argument list (no shell); the only variable input is a validated commit hash.

import { execFileSync } from 'node:child_process';

const SEP = '\x1f';
function git(root, args, max = 8 * 1024 * 1024) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: max, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 15000 });
}
const tryGit = (root, args, max) => { try { return git(root, args, max); } catch { return null; } };
const taskFromSubject = (s) => (String(s).match(/\((M\d+-T\d+)\)/) || [])[1] || null;
const taskFromBranch = (b) => { const m = String(b).match(/task-(m\d+-t\d+)(?:-|$)/i); return m ? m[1].toUpperCase() : null; };
// never show credentials embedded in remote URLs (https://user:token@host/...)
const maskUrl = (u) => String(u).replace(/(\/\/)[^/@\s]+@/, '$1***@');

export function gitInfo(root, { limit = 150 } = {}) {
  if (tryGit(root, ['rev-parse', '--is-inside-work-tree'])?.trim() !== 'true') return { available: false, reason: 'Not a git repository' };
  const hasCommits = tryGit(root, ['rev-parse', '--verify', '-q', 'HEAD']) !== null;
  const current = (tryGit(root, ['rev-parse', '--abbrev-ref', 'HEAD']) || '').trim();
  if (!hasCommits) return { available: true, empty: true, current, branches: [], commits: [], remotes: [], status: { changed: 0 } };

  // base branch: origin/HEAD, else main/master, else current
  let base = (tryGit(root, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']) || '').trim().replace(/^origin\//, '');
  if (!base) base = ['main', 'master', 'develop'].find((b) => tryGit(root, ['rev-parse', '--verify', '-q', `refs/heads/${b}`]) !== null) || current;

  const remotes = [...new Set((tryGit(root, ['remote', '-v']) || '').split(/\r?\n/).filter(Boolean)
    .map((l) => { const [name, url] = l.split(/\s+/); return `${name} ${maskUrl(url)}`; }))]
    .map((s) => ({ name: s.split(' ')[0], url: s.split(' ')[1] }));

  const merged = new Set((tryGit(root, ['branch', '--format=%(refname:short)', '--merged', base]) || '').split(/\r?\n/).filter(Boolean));
  const refs = (tryGit(root, ['for-each-ref', '--sort=-committerdate', '--count=200',
    `--format=%(refname)${SEP}%(refname:short)${SEP}%(objectname:short)${SEP}%(committerdate:iso-strict)${SEP}%(upstream:short)${SEP}%(upstream:track)${SEP}%(subject)`,
    'refs/heads', 'refs/remotes']) || '').split(/\r?\n/).filter(Boolean);
  const branches = [];
  for (const line of refs) {
    const [ref, name, sha, date, upstream, track, subject] = line.split(SEP);
    if (/\/HEAD$/.test(ref)) continue;
    const remote = ref.startsWith('refs/remotes/');
    const b = { name, remote, sha, date, upstream: upstream || '', track: (track || '').replace(/[[\]]/g, ''), subject, task: taskFromBranch(name), isBase: !remote && name === base, isCurrent: !remote && name === current };
    if (!remote) {
      b.merged = merged.has(name) && name !== base;
      if (name !== base && branches.filter((x) => !x.remote).length < 40) {
        const c = (tryGit(root, ['rev-list', '--left-right', '--count', `${base}...${name}`]) || '').trim().split(/\s+/);
        if (c.length === 2) { b.behind = Number(c[0]); b.ahead = Number(c[1]); }
      }
    }
    branches.push(b);
  }

  const log = tryGit(root, ['log', '--branches', '--remotes', '--tags', '--date-order', `-n${Math.min(Math.max(limit, 10), 500)}`,
    `--format=%H${SEP}%h${SEP}%P${SEP}%an${SEP}%aI${SEP}%D${SEP}%s`]) || '';
  const commits = log.split(/\r?\n/).filter(Boolean).map((l) => {
    const [sha, short, parents, author, date, refsTxt, subject] = l.split(SEP);
    const decorations = refsTxt ? refsTxt.split(', ').map((r) => r.replace(/^HEAD -> /, '')).filter((r) => r && r !== 'HEAD' && !/\/HEAD$/.test(r)) : [];
    return { sha, short, parents: parents ? parents.split(' ') : [], author, date, refs: decorations, head: /(^|, )HEAD( ->|$)/.test(refsTxt || ''), subject, task: taskFromSubject(subject) || decorations.map(taskFromBranch).find(Boolean) || null };
  });

  const porcelain = (tryGit(root, ['status', '--porcelain=v1']) || '').split(/\r?\n/).filter((l) => l && !/\.inchstone\//.test(l));
  return {
    available: true, current, base, remotes, branches, commits,
    status: { changed: porcelain.length, files: porcelain.slice(0, 30).map((l) => ({ code: l.slice(0, 2).trim(), path: l.slice(3) })) },
  };
}

export function gitShow(root, sha) {
  if (!/^[0-9a-f]{7,40}$/i.test(String(sha))) throw Object.assign(new Error('Invalid commit hash'), { code: 400 });
  const meta = tryGit(root, ['show', '-s', `--format=%H${SEP}%P${SEP}%an${SEP}%aI${SEP}%cn${SEP}%cI${SEP}%B`, sha]);
  if (meta === null) throw Object.assign(new Error('Commit not found'), { code: 404 });
  const [full, parents, author, date, committer, cdate, body] = meta.split(SEP);
  const stat = tryGit(root, ['show', '--format=', '--stat=200', '--find-renames', sha]) || '';
  const LIMIT = 400 * 1024;
  let patch = tryGit(root, ['show', '--format=', '--patch', '--find-renames', '--no-color', '--no-ext-diff', sha], 16 * 1024 * 1024) || '';
  const truncated = patch.length > LIMIT;
  if (truncated) patch = patch.slice(0, LIMIT);
  return { sha: full, parents: parents ? parents.split(' ') : [], author, date, committer, committerDate: cdate, message: body.trim(), task: taskFromSubject(body), stat: stat.trim(), patch, truncated };
}
