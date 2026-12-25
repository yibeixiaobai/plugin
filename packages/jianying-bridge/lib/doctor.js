import { getBridgePaths, getCandidateDraftDirs, getFlavor, getPythonCommand } from './config.js'
import { listDrafts, runPythonWorker } from './runtime.js'

export async function runDoctor(options = {}) {
  const flavor = options.flavor ?? getFlavor()
  const listing = await listDrafts(options.draftsDir)
  let pyDeps = { ok: false, pyJianYingDraft: false, pyCapCut: false }
  try {
    pyDeps = await runPythonWorker('check_deps', {}, { flavor })
  } catch (err) {
    pyDeps = { ok: false, error: err.message, pyJianYingDraft: false, pyCapCut: false }
  }

  return {
    ok: listing.exists || Boolean(pyDeps.pyJianYingDraft || pyDeps.pyCapCut),
    platform: process.platform,
    flavor,
    python: getPythonCommand(),
    draftsDir: listing.draftsDir,
    draftsDirExists: listing.exists,
    draftCount: listing.drafts.length,
    candidateDraftDirs: getCandidateDraftDirs(flavor),
    pythonDeps: pyDeps,
    paths: getBridgePaths(),
    hints: [
      ...(listing.exists ? [] : ['Set JIANYING_DRAFTS_DIR to your local Jianying/CapCut drafts folder if stored in a custom location.']),
      ...(pyDeps.pyJianYingDraft || pyDeps.pyCapCut ? [] : ['Run `jianying-cli setup deps` to install pyJianYingDraft (or `--flavor capcut` for pyCapCut).']),
    ],
  }
}
