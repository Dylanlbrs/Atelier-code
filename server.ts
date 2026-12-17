import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  askGeminiTutor,
  generateGeminiChallenge,
  generateGeminiPredictions,
  generateGeminiProgram,
  generateGeminiSymbolDescriptions,
  mapGeminiError,
  type DescribeSymbolInput,
  type TutorChatTurn,
  type TutorContextPayload,
} from './server/geminiService.ts';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        message?: unknown;
        history?: unknown;
        context?: TutorContextPayload;
      };

      const message = typeof body?.message === 'string' ? body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'Veuillez saisir une question avant d’envoyer.' });
        return;
      }

      const history: TutorChatTurn[] = Array.isArray(body?.history)
        ? body.history
            .filter(
              (item): item is TutorChatTurn =>
                Boolean(item) &&
                (item.role === 'user' || item.role === 'model') &&
                typeof item.text === 'string'
            )
            .slice(-16)
        : [];

      const context: TutorContextPayload = body?.context ?? {
        mode: 'web',
        activeFile: 'html',
        files: { html: '', css: '', js: '' },
      };

      const reply = await askGeminiTutor({ message, history, context });
      res.json({ reply });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/ai/describe', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        mode?: 'web' | 'script' | 'python';
        files?: { html?: string; css?: string; js?: string; python?: string };
        symbols?: DescribeSymbolInput[];
      };

      const symbols = Array.isArray(body?.symbols)
        ? body.symbols.filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
        : [];

      if (symbols.length === 0) {
        res.status(400).json({ error: 'Aucun élément à décrire n’a été fourni.' });
        return;
      }

      const mode =
        body?.mode === 'python'
          ? 'python'
          : body?.mode === 'script'
          ? 'script'
          : 'web';

      const descriptions = await generateGeminiSymbolDescriptions({
        mode,
        files: {
          html: typeof body?.files?.html === 'string' ? body.files.html : '',
          css: typeof body?.files?.css === 'string' ? body.files.css : '',
          js: typeof body?.files?.js === 'string' ? body.files.js : '',
          python: typeof body?.files?.python === 'string' ? body.files.python : '',
        },
        symbols,
      });

      res.json({ descriptions });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/ai/generate-predictions', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        language?: unknown;
        topic?: unknown;
        difficulty?: unknown;
        count?: unknown;
        avoidTitles?: unknown;
      };

      const language: 'python' | 'js' = body?.language === 'js' ? 'js' : 'python';
      const difficulty: 'Débutant' | 'Intermédiaire' =
        body?.difficulty === 'Intermédiaire' ? 'Intermédiaire' : 'Débutant';
      const topic =
        typeof body?.topic === 'string' && body.topic.trim()
          ? body.topic.trim().slice(0, 80)
          : 'Notions variées';
      const count =
        typeof body?.count === 'number' && Number.isFinite(body.count) ? body.count : 4;
      const avoidTitles = Array.isArray(body?.avoidTitles)
        ? body.avoidTitles.filter((t): t is string => typeof t === 'string').slice(0, 20)
        : [];

      const items = await generateGeminiPredictions({
        language,
        topic,
        difficulty,
        count,
        avoidTitles,
      });

      res.json({ items });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/ai/generate-challenge', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        mode?: unknown;
        files?: { html?: string; css?: string; js?: string; python?: string };
        programTitle?: unknown;
        topic?: unknown;
        difficulty?: unknown;
        avoidTitles?: unknown;
      };

      const mode =
        body?.mode === 'python'
          ? 'python'
          : body?.mode === 'script'
          ? 'script'
          : 'web';
      const difficulty: 'Débutant' | 'Intermédiaire' =
        body?.difficulty === 'Intermédiaire' ? 'Intermédiaire' : 'Débutant';

      const challenge = await generateGeminiChallenge({
        mode,
        files: {
          html: typeof body?.files?.html === 'string' ? body.files.html : '',
          css: typeof body?.files?.css === 'string' ? body.files.css : '',
          js: typeof body?.files?.js === 'string' ? body.files.js : '',
          python: typeof body?.files?.python === 'string' ? body.files.python : '',
        },
        programTitle:
          typeof body?.programTitle === 'string' ? body.programTitle.slice(0, 120) : undefined,
        topic: typeof body?.topic === 'string' ? body.topic.slice(0, 80) : undefined,
        difficulty,
        avoidTitles: Array.isArray(body?.avoidTitles)
          ? body.avoidTitles.filter((t): t is string => typeof t === 'string').slice(0, 20)
          : [],
      });

      if (!challenge) {
        res.status(502).json({
          error: 'Gemini n’a pas pu structurer un défi valide cette fois. Réessayez.',
        });
        return;
      }

      res.json({ challenge });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/ai/generate-program', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        mode?: unknown;
        difficulty?: unknown;
        idea?: unknown;
      };

      const idea = typeof body?.idea === 'string' ? body.idea.trim().slice(0, 220) : '';
      if (!idea) {
        res.status(400).json({ error: 'Veuillez indiquer un thème ou une idée de programme.' });
        return;
      }

      const mode =
        body?.mode === 'python'
          ? 'python'
          : body?.mode === 'script'
          ? 'script'
          : 'web';
      const difficulty: 'Débutant' | 'Intermédiaire' =
        body?.difficulty === 'Intermédiaire' ? 'Intermédiaire' : 'Débutant';

      const program = await generateGeminiProgram({ mode, difficulty, idea });
      if (!program) {
        res.status(502).json({
          error: 'Gemini n’a pas pu générer un programme complet cette fois. Réessayez.',
        });
        return;
      }

      res.json({ program });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Route introuvable' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Application non compilée.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Atelier Code server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
