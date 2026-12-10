import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { google } from "googleapis";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { PDFParse } from "pdf-parse";
import { createWorker } from "tesseract.js";
import rateLimit from "express-rate-limit";
import helmet from "helmet";

dotenv.config();

const app = express();
const PORT = 3001;
// Automatically check Google Drive every 5 minutes.
const DRIVE_CHECK_INTERVAL = 5 * 60 * 1000;

// Private local storage for Google OAuth tokens.
const privateDir = path.join(process.cwd(), "private");
const tokenFile = path.join(privateDir, "google-tokens.json");

// Store IDs of certificates already processed.
const processedCertificatesFile = path.join(
  privateDir,
  "processed-certificates.json"
);

// Read previously processed certificate IDs.
async function readProcessedCertificates() {
  try {
    const data = await fs.readFile(
      processedCertificatesFile,
      "utf8"
    );

    return JSON.parse(data);
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
}


// Save processed certificate IDs privately.
async function saveProcessedCertificates(ids) {
  await fs.mkdir(privateDir, { recursive: true });

  await fs.writeFile(
    processedCertificatesFile,
    JSON.stringify(ids, null, 2),
    { mode: 0o600 }
  );
}


// Extract text from one PDF or image certificate.
async function extractOneCertificate(drive, file) {
  let parser = null;
  let worker = null;

  try {
    const response = await drive.files.get(
      {
        fileId: file.id,
        alt: "media",
        supportsAllDrives: true,
      },
      {
        responseType: "arraybuffer",
      }
    );

    const fileBuffer = Buffer.from(response.data);
    let extractedText = "";

    if (file.mimeType === "application/pdf") {
      parser = new PDFParse({ data: fileBuffer });

      try {
        const result = await parser.getText();
        extractedText = result.text || "";

        if (!hasUsableCertificateText(extractedText)) {
          const screenshot = await parser.getScreenshot({
            scale: 3,
            imageBuffer: true,
          });
          worker = await createWorker("eng");
          try {
            await worker.setParameters({
              tessedit_pageseg_mode: "3",
            });
            const ocrPages = [];
            for (const page of screenshot.pages || []) {
              const ocrResult = await worker.recognize(page.data);
              ocrPages.push(ocrResult.data.text || "");
            }
            extractedText = ocrPages.join("\n");
          } finally {
            await worker.terminate();
            worker = null;
          }
        }
      } finally {
        await parser.destroy();
        parser = null;
      }
    } else if (
      file.mimeType === "image/jpeg" ||
      file.mimeType === "image/png"
    ) {
      worker = await createWorker("eng");

      try {
        const result = await worker.recognize(fileBuffer);
        extractedText = result.data.text || "";
      } finally {
        await worker.terminate();
        worker = null;
      }
    } else {
      throw new Error("Unsupported certificate file type.");
    }

    const cleanedText = cleanExtractedText(extractedText);
    const titleFromFilename = path.parse(file.name).name;
    const details = extractCertificateDetails(titleFromFilename, cleanedText);

    return normalizeCertificateMetadata({
      source: "Google Drive",
      driveFileId: file.id,
      titleFromFilename,
      title: details.title,
      category: details.category,
      issuer: details.issuer,
      issuedDate: details.issuedDate,
      earnedDate: details.earnedDate,
      needsReview: details.needsReview,
      mimeType: file.mimeType,
      text: cleanedText,
      status: "pending_review",
    });

  } finally {
    if (parser) {
      try {
        await parser.destroy();
      } catch {}
    }

    if (worker) {
      try {
        await worker.terminate();
      } catch {}
    }
  }
}

// Check Google Drive for certificates that have not been processed.
async function checkForNewCertificates() {
  try {
    const tokens = await readGoogleTokens();

    if (!tokens.refresh_token) {
      console.log("Drive check skipped: Google is not authorized.");
      return;
    }

    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

    if (!folderId) {
      console.log("Drive check skipped: folder ID is missing.");
      return;
    }

    oauth2Client.setCredentials(tokens);

    const drive = google.drive({
      version: "v3",
      auth: oauth2Client,
    });

    const result = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "files(id, name, mimeType, modifiedTime)",
      orderBy: "name",
      pageSize: 100,
    });

    const supportedFiles = (result.data.files || []).filter(
      (file) =>
        file.mimeType === "application/pdf" ||
        file.mimeType === "image/jpeg" ||
        file.mimeType === "image/png"
    );

    const processedIds = await readProcessedCertificates();
    const newCertificates = supportedFiles.filter(
      (file) => !processedIds.includes(file.id)
    );

    if (newCertificates.length === 0) {
      console.log("Drive check complete: no new certificates.");
      return;
    }

    const extractedCertificates = [];

    for (const file of newCertificates) {
      try {
        const certificate = await extractOneCertificate(drive, file);
        extractedCertificates.push(certificate);
        console.log(`New certificate extracted: ${file.name}`);
      } catch (error) {
        console.error(
          `Failed to extract ${file.name}:`,
          error.message
        );
      }
    }

    // Save extracted certificates privately for review.
    const reviewFile = path.join(
      privateDir,
      "certificates-pending-review.json"
    );

    let existingCertificates = [];

    try {
      existingCertificates = JSON.parse(
        await fs.readFile(reviewFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }

    const existingIds = new Set(
      existingCertificates.map((certificate) => certificate.driveFileId)
    );

    const combinedCertificates = [
      ...existingCertificates,
      ...extractedCertificates.filter(
        (certificate) => !existingIds.has(certificate.driveFileId)
      ),
    ];

    await fs.mkdir(privateDir, { recursive: true });

    await fs.writeFile(
      reviewFile,
      JSON.stringify(combinedCertificates, null, 2),
      { mode: 0o600 }
    );

    // Mark only successfully extracted certificates as processed.
    const successfullyProcessedIds = extractedCertificates.map(
      (certificate) => certificate.driveFileId
    );

    await saveProcessedCertificates([
      ...new Set([...processedIds, ...successfullyProcessedIds]),
    ]);

    console.log(
      `Drive check complete: ${successfullyProcessedIds.length} new certificate(s) saved for review.`
    );
  } catch (error) {
    console.error("Automatic Drive check failed:", error.message);
  }
}

const allowedOrigins = [
  "http://localhost:5173",
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header, such as local server tools.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);
// Add security-related HTTP headers.
app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "frame-ancestors": [
          "'self'",
          "http://localhost:5173",
        ],
      },
    },
  })
);

// Limit incoming JSON request size.
app.use(express.json({ limit: "1mb" }));

app.use(cookieParser());

// =====================================
// ADMIN AUTHENTICATION
// =====================================

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!ADMIN_PASSWORD || !SESSION_SECRET) {
  throw new Error(
    "ADMIN_PASSWORD and SESSION_SECRET must be configured in .env"
  );
}

// Temporary in-memory sessions.
// Restarting the backend will log out the admin.
const adminSessions = new Map();

// Temporary OAuth states linked to the admin session.
const oauthStates = new Map();

// Remove expired OAuth states every minute.
setInterval(() => {
  const now = Date.now();

  for (const [state, session] of oauthStates.entries()) {
    if (session.expiresAt <= now) {
      oauthStates.delete(state);
    }
  }
}, 60 * 1000).unref();

const SESSION_DURATION = 8 * 60 * 60 * 1000;

// Periodically remove expired admin sessions.
setInterval(() => {
  const now = Date.now();

  for (const [sessionId, session] of adminSessions.entries()) {
    if (session.expiresAt <= now) {
      adminSessions.delete(sessionId);
    }
  }
}, 60 * 1000).unref();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "Too many login attempts. Please try again later.",
  },
});

function requireAdmin(req, res, next) {
  const sessionId = req.cookies.admin_session;

  if (!sessionId) {
    return res.status(401).json({
      error: "Please log in to access the admin panel.",
    });
  }

  const session = adminSessions.get(sessionId);

  if (!session || session.expiresAt < Date.now()) {
    adminSessions.delete(sessionId);

    res.clearCookie("admin_session");

    return res.status(401).json({
      error: "Your session has expired. Please log in again.",
    });
  }

  next();
}

// Admin login
app.post("/admin/login", loginLimiter, (req, res) => {
  const { password } = req.body;

  if (
    typeof password !== "string" ||
    password.length !== ADMIN_PASSWORD.length ||
    !crypto.timingSafeEqual(
      Buffer.from(password),
      Buffer.from(ADMIN_PASSWORD)
    )
  ) {
    return res.status(401).json({
      error: "Incorrect admin password.",
    });
  }

  // Remove any previous session associated with this browser.
  const previousSessionId = req.cookies.admin_session;

  if (previousSessionId) {
    adminSessions.delete(previousSessionId);
  }

  const sessionId = crypto.randomBytes(32).toString("hex");

  adminSessions.set(sessionId, {
    expiresAt: Date.now() + SESSION_DURATION,
  });

  res.cookie("admin_session", sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION,
    path: "/",
  });

  return res.json({
    message: "Login successful.",
  });
});

// Check current login status
app.get("/admin/session", requireAdmin, (req, res) => {
  return res.json({
    authenticated: true,
  });
});


// Permanently delete a certificate from the removed archive only.
// The original Google Drive file is NOT deleted.
app.delete(
  "/admin/certificates/:driveFileId/removed",
  async (req, res) => {
    try {
      const { driveFileId } = req.params;

      const removedFile = path.join(
        privateDir,
        "certificates-removed.json"
      );

      let removedCertificates = [];

      try {
        removedCertificates = JSON.parse(
          await fs.readFile(removedFile, "utf8")
        );
      } catch (error) {
        if (error.code === "ENOENT") {
          return res.status(404).json({
            error: "No removed certificates were found.",
          });
        }
        throw error;
      }

      const certificateExists = removedCertificates.some(
        (item) => item.driveFileId === driveFileId
      );

      if (!certificateExists) {
        return res.status(404).json({
          error: "Certificate not found in the removed archive.",
        });
      }

      const updatedRemovedCertificates = removedCertificates.filter(
        (item) => item.driveFileId !== driveFileId
      );

      await fs.writeFile(
        removedFile,
        JSON.stringify(updatedRemovedCertificates, null, 2),
        { mode: 0o600 }
      );

      return res.json({
        message: "Certificate permanently removed from the archive.",
      });
    } catch (error) {
      console.error(
        "Could not permanently remove certificate:",
        error.message
      );

      return res.status(500).json({
        error: "Could not permanently remove certificate.",
      });
    }
  }
);


// Admin logout
app.post("/admin/logout", (req, res) => {
  const sessionId = req.cookies.admin_session;

  if (sessionId) {
  adminSessions.delete(sessionId);

  // Remove OAuth states associated with this admin session.
  for (const [state, session] of oauthStates.entries()) {
    if (session.adminSessionId === sessionId) {
      oauthStates.delete(state);
    }
  }
}

  res.clearCookie("admin_session", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });

  return res.json({
    message: "Logged out successfully.",
  });
});

// Protect all other admin routes
app.use("/admin", (req, res, next) => {
  if (
    req.path === "/login" ||
    req.path === "/logout" ||
    req.path === "/session"
  ) {
    return next();
  }

  return requireAdmin(req, res, next);
});

// Protect Google Drive management routes
app.use("/drive", requireAdmin);

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

// Save Google OAuth tokens on the backend only.
async function saveGoogleTokens(tokens) {
  await fs.mkdir(privateDir, { recursive: true });

  await fs.writeFile(
    tokenFile,
    JSON.stringify(tokens, null, 2),
    { mode: 0o600 }
  );
}

// Read the saved Google OAuth tokens.
async function readGoogleTokens() {
  const data = await fs.readFile(tokenFile, "utf8");
  return JSON.parse(data);
}

// Normalize extracted text.
function cleanExtractedText(text) {
  return (text || "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 12000);
}

function hasUsableCertificateText(text) {
  return String(text || "")
    .replace(/--\s*\d+\s+of\s+\d+\s+--/gi, "")
    .replace(/\s+/g, " ")
    .trim().length >= 20;
}

function normalizeCertificateField(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const normalizedValue = String(value).trim();
  return normalizedValue === "" ? null : normalizedValue;
}

function isDeanAwardCertificate(certificate = {}) {
  return /dean.?s\s+(?:award|list)/i.test(
    `${certificate.title || ""} ${certificate.titleFromFilename || ""}`
  );
}

function normalizeDeanAwardDate(value) {
  const normalizedValue = normalizeCertificateField(value);

  if (!normalizedValue) {
    return null;
  }

  return normalizedValue.match(/\b(20\d{2})\b/)?.[1] || normalizedValue;
}

function normalizeCertificateMetadata(certificate = {}) {
  const title = normalizeCertificateField(certificate.title) || "Untitled Certificate";
  const category = normalizeCertificateField(certificate.category) || "Other";
  const issuer = normalizeCertificateField(certificate.issuer);
  const extractedDetails =
    certificate.text && (!certificate.earnedDate || !certificate.issuedDate)
      ? extractCertificateDetails(
          certificate.titleFromFilename || title,
          certificate.text
        )
      : null;
  let earnedDate =
    normalizeCertificateField(certificate.earnedDate) ||
    normalizeCertificateField(certificate.date) ||
    extractedDetails?.earnedDate;
  let issuedDate =
    normalizeCertificateField(certificate.issuedDate) ||
    extractedDetails?.issuedDate ||
    earnedDate;

  if (isDeanAwardCertificate({ ...certificate, title })) {
    earnedDate = normalizeDeanAwardDate(earnedDate);
    issuedDate = normalizeDeanAwardDate(issuedDate) || earnedDate;
  }

  return {
    ...certificate,
    title,
    category,
    issuer,
    issuedDate,
    earnedDate,
    needsReview:
    !title ||
    !earnedDate ||
    !issuer,
  };
}

// Update older pending certificates with the new metadata fields.
app.post("/admin/certificates/reprocess-metadata", async (req, res) => {
  try {
    const reviewFile = path.join(
      privateDir,
      "certificates-pending-review.json"
    );

    let certificates = [];

    try {
      certificates = JSON.parse(
        await fs.readFile(reviewFile, "utf8")
      );
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    let drive = null;
    const updatedCertificates = await Promise.all(certificates.map(async (certificate) => {
      let sourceText = certificate.text || "";

      if (!hasUsableCertificateText(sourceText) && certificate.driveFileId) {
        try {
          const tokens = await readGoogleTokens();
          if (tokens.refresh_token) {
            oauth2Client.setCredentials(tokens);
            drive = drive || google.drive({
              version: "v3",
              auth: oauth2Client,
            });
            const refreshed = await extractOneCertificate(drive, {
              id: certificate.driveFileId,
              name: `${certificate.titleFromFilename || certificate.title || "certificate"}.${certificate.mimeType === "application/pdf" ? "pdf" : "jpg"}`,
              mimeType: certificate.mimeType,
            });
            sourceText = refreshed.text || sourceText;
            certificate = { ...certificate, ...refreshed };
          }
        } catch (error) {
          console.error(
            `Could not re-extract certificate ${certificate.driveFileId}:`,
            error.message
          );
        }
      }

      const details = extractCertificateDetails(
        certificate.titleFromFilename || "Untitled Certificate",
        sourceText
      );
      const titleYear = String(
        certificate.titleFromFilename || certificate.title || ""
      ).match(/\b(20\d{2})\b/)?.[1] || null;
      const fallbackDate =
        details.earnedDate ||
        details.issuedDate ||
        (details.category === "Academic Awards" && titleYear
          ? titleYear
          : null);

      const normalized = normalizeCertificateMetadata({
        ...certificate,
        title: certificate.title || details.title,
        category: certificate.category || details.category,
        issuer: certificate.issuer || details.issuer,
        issuedDate: certificate.issuedDate || certificate.earnedDate ||
          certificate.date || fallbackDate,
        earnedDate: certificate.earnedDate || certificate.date ||
          fallbackDate,
        needsReview: !(
          (certificate.issuer || details.issuer) &&
          (certificate.earnedDate || certificate.date || fallbackDate) &&
          (certificate.issuedDate || certificate.earnedDate ||
            certificate.date || fallbackDate)
        ),
      });

      return { ...normalized, text: sourceText };
    }));

    await fs.mkdir(privateDir, { recursive: true });

    await fs.writeFile(
      reviewFile,
      JSON.stringify(updatedCertificates, null, 2),
      { mode: 0o600 }
    );

    return res.json({
      message: "Pending certificate metadata migration completed.",
      count: updatedCertificates.length,
      updated: updatedCertificates.filter(
        (certificate) => certificate.needsReview === true
      ).length,
    });
  } catch (error) {
    console.error("Metadata migration failed:", error.message);

    return res.status(500).json({
      error: "Could not update pending certificate metadata.",
    });
  }
});


// Check whether the private token file exists.
app.get("/drive/status", async (req, res) => {
  try {
    const tokens = await readGoogleTokens();

    return res.json({
      tokenFileExists: true,
      refreshTokenSaved: Boolean(tokens.refresh_token),
    });
  } catch {
    return res.json({
      tokenFileExists: false,
      refreshTokenSaved: false,
    });
  }
});

// Basic server health check.
app.get("/", (req, res) => {
  res.json({
    message: "Portfolio Certificate Server is running!",
    driveFolderConfigured: Boolean(
      process.env.GOOGLE_DRIVE_FOLDER_ID
    ),
  });
});

// Start Google authorization.
app.get("/auth/google", requireAdmin, (req, res) => {
  const state = crypto.randomBytes(32).toString("hex");
  const adminSessionId = req.cookies.admin_session;
  oauthStates.set(state, {
  adminSessionId,
  expiresAt: Date.now() + 5 * 60 * 1000,
});

  res.cookie("oauth_state", state, {
  httpOnly: true,
  signed: false,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: 5 * 60 * 1000,
  path: "/",
});
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: [
      "https://www.googleapis.com/auth/drive.readonly",
    ],
    state,
    prompt: "consent",
  });

  return res.redirect(url);
});

// Handle Google's OAuth callback.
app.get("/oauth2callback", async (req, res) => {
  const expectedState = req.cookies.oauth_state;
const receivedState = req.query.state;

res.clearCookie("oauth_state", {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
});

const oauthSession = 
  typeof receivedState === "string"
    ? oauthStates.get(receivedState)
    : null;

// Remove the state immediately so it cannot be reused.
if (typeof receivedState === "string") {
  oauthStates.delete(receivedState);
}

const currentAdminSessionId = req.cookies.admin_session;
const currentAdminSession = currentAdminSessionId
  ? adminSessions.get(currentAdminSessionId)
  : null;

if (
  !expectedState ||
  typeof receivedState !== "string" ||
  receivedState !== expectedState ||
  !oauthSession ||
  oauthSession.expiresAt < Date.now() ||
  oauthSession.adminSessionId !== currentAdminSessionId ||
  !currentAdminSession ||
  currentAdminSession.expiresAt < Date.now()
) {
  return res
    .status(400)
    .send("OAuth state verification failed. Please log in and try again.");
}

  const code = req.query.code;

  if (typeof code !== "string") {
    return res
      .status(400)
      .send("Authorization code is missing.");
  }

  try {
    const { tokens } = await oauth2Client.getToken(code);

    // Preserve an existing refresh token if Google does not
    // return a new one during reauthorization.
    const existingTokens = await fs
      .readFile(tokenFile, "utf8")
      .then((data) => JSON.parse(data))
      .catch(() => ({}));

    const tokensToSave = {
      ...existingTokens,
      ...tokens,
      refresh_token:
        tokens.refresh_token || existingTokens.refresh_token,
    };

    if (!tokensToSave.refresh_token) {
      return res
        .status(400)
        .send(
          "No refresh token was received. Check Google authorization settings and try again."
        );
    }

    await saveGoogleTokens(tokensToSave);

    return res.send(
      "Google authorization succeeded. The token was saved on the server."
    );
  } catch (error) {
    console.error(
      "Google authorization or token storage failed:",
      error.message
    );

    return res
      .status(500)
      .send(
        "Google authorization failed. Check the server terminal for details."
      );
  }
});

// List certificate file metadata from the private Google Drive folder.
app.get("/drive/certificates", async (req, res) => {
  try {
    const tokens = await readGoogleTokens();

    if (!tokens.refresh_token) {
      return res.status(401).json({
        error: "Google Drive is not authorized yet.",
      });
    }

    oauth2Client.setCredentials(tokens);

    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

    if (!folderId) {
      return res.status(500).json({
        error: "Google Drive folder ID is not configured.",
      });
    }

    const drive = google.drive({
      version: "v3",
      auth: oauth2Client,
    });

    const result = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "files(id, name, mimeType, modifiedTime)",
      orderBy: "name",
      pageSize: 100,
    });

    const files = result.data.files || [];

    return res.json({
      count: files.length,
      files,
    });
  } catch (error) {
    console.error("Google Drive listing failed:", error.message);

    return res.status(500).json({
      error:
        "Unable to list Google Drive files. Check the server terminal.",
    });
  }
});

// Read extracted certificates awaiting admin review.
app.get("/admin/certificates/pending", async (req, res) => {
  try {
    const reviewFile = path.join(
      privateDir,
      "certificates-pending-review.json"
    );

    let certificates = [];

    try {
      const data = await fs.readFile(reviewFile, "utf8");
      certificates = JSON.parse(data);
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }

    const normalizedCertificates = certificates.map(
      normalizeCertificateMetadata
    );

    return res.json({
      count: normalizedCertificates.length,
      certificates: normalizedCertificates,
    });
  } catch (error) {
    console.error("Could not read pending certificates:", error.message);

    return res.status(500).json({
      error: "Could not load pending certificates.",
    });
  }
});


// Approve a certificate and save it to the private approved list.
app.post("/admin/certificates/:driveFileId/approve", async (req, res) => {
  try {
    const { driveFileId } = req.params;

    const reviewFile = path.join(
      privateDir,
      "certificates-pending-review.json"
    );

    const approvedFile = path.join(
      privateDir,
      "certificates-approved.json"
    );

    let pendingCertificates = [];
    let approvedCertificates = [];

    try {
      pendingCertificates = JSON.parse(
        await fs.readFile(reviewFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    try {
      approvedCertificates = JSON.parse(
        await fs.readFile(approvedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    const certificate = pendingCertificates.find(
      (item) => item.driveFileId === driveFileId
    );

    if (!certificate) {
      return res.status(404).json({
        error: "Certificate not found in the pending review list.",
      });
    }

    if (
      !certificate.title ||
      !certificate.category ||
      !certificate.earnedDate ||
      certificate.needsReview
    ) {
      return res.status(400).json({
        error:
          "Please verify the certificate title, category, and earned date before approving it.",
      });
    }

    const alreadyApproved = approvedCertificates.some(
      (item) => item.driveFileId === driveFileId
    );

    if (!alreadyApproved) {
      approvedCertificates.push({
        ...certificate,
        status: "approved",
        approvedAt: new Date().toISOString(),
      });
    }

    await fs.mkdir(privateDir, { recursive: true });

    const remainingPendingCertificates = pendingCertificates.filter(
      (item) => item.driveFileId !== driveFileId
    );

    await fs.writeFile(
      approvedFile,
      JSON.stringify(approvedCertificates, null, 2),
      { mode: 0o600 }
    );

    await fs.writeFile(
      reviewFile,
      JSON.stringify(remainingPendingCertificates, null, 2),
      { mode: 0o600 }
    );

    const approvedCertificate = approvedCertificates.find(
      (item) => item.driveFileId === driveFileId
    );

    return res.json({
      message: "Certificate approved successfully.",
      certificate: approvedCertificate,
    });
  } catch (error) {
    console.error("Could not approve certificate:", error.message);

    return res.status(500).json({
      error: "Could not approve certificate.",
    });
  }
});

// Get approved certificates for the local admin page.
app.get("/admin/certificates/approved", async (req, res) => {
  try {
    const approvedFile = path.join(
      privateDir,
      "certificates-approved.json"
    );

    let approvedCertificates = [];

    try {
      approvedCertificates = JSON.parse(
        await fs.readFile(approvedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    return res.json(approvedCertificates);
  } catch (error) {
    console.error("Could not load approved certificates:", error.message);

    return res.status(500).json({
      error: "Could not load approved certificates.",
    });
  }
});

// Soft-delete an approved certificate by moving it to the removed archive.
app.delete("/admin/certificates/:driveFileId/approved", async (req, res) => {
  try {
    const { driveFileId } = req.params;

    const approvedFile = path.join(
      privateDir,
      "certificates-approved.json"
    );

    const removedFile = path.join(
      privateDir,
      "certificates-removed.json"
    );

    let approvedCertificates = [];
    let removedCertificates = [];

    try {
      approvedCertificates = JSON.parse(
        await fs.readFile(approvedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({
          error: "Approved certificate not found.",
        });
      }
      throw error;
    }

    try {
      removedCertificates = JSON.parse(
        await fs.readFile(removedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    const certificate = approvedCertificates.find(
      (item) => item.driveFileId === driveFileId
    );

    if (!certificate) {
      return res.status(404).json({
        error: "Certificate not found in the approved list.",
      });
    }

    const alreadyArchived = removedCertificates.some(
      (item) => item.driveFileId === driveFileId
    );

    if (!alreadyArchived) {
      removedCertificates.push({
        ...certificate,
        removedAt: new Date().toISOString(),
      });
    }

    const updatedApprovedCertificates = approvedCertificates.filter(
      (item) => item.driveFileId !== driveFileId
    );

    await fs.mkdir(privateDir, { recursive: true });

    await fs.writeFile(
      removedFile,
      JSON.stringify(removedCertificates, null, 2),
      { mode: 0o600 }
    );

    await fs.writeFile(
      approvedFile,
      JSON.stringify(updatedApprovedCertificates, null, 2),
      { mode: 0o600 }
    );

    return res.json({
      message: "Certificate moved to the removed archive.",
    });
  } catch (error) {
    console.error("Could not archive approved certificate:", error.message);

    return res.status(500).json({
      error: "Could not remove approved certificate.",
    });
  }
});

// Restore a certificate from the removed archive.
app.post("/admin/certificates/:driveFileId/restore", async (req, res) => {
  try {
    const { driveFileId } = req.params;

    const approvedFile = path.join(
      privateDir,
      "certificates-approved.json"
    );

    const removedFile = path.join(
      privateDir,
      "certificates-removed.json"
    );

    let approvedCertificates = [];
    let removedCertificates = [];

    try {
      removedCertificates = JSON.parse(
        await fs.readFile(removedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({
          error: "No removed certificates were found.",
        });
      }
      throw error;
    }

    try {
      approvedCertificates = JSON.parse(
        await fs.readFile(approvedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    const certificate = removedCertificates.find(
      (item) => item.driveFileId === driveFileId
    );

    if (!certificate) {
      return res.status(404).json({
        error: "Certificate not found in the removed archive.",
      });
    }

    const alreadyApproved = approvedCertificates.some(
      (item) => item.driveFileId === driveFileId
    );

    if (alreadyApproved) {
      return res.status(409).json({
        error: "This certificate is already approved.",
      });
    }

    const restoredCertificate = {
      ...certificate,
      status: "approved",
    };

    delete restoredCertificate.removedAt;

    approvedCertificates.push(restoredCertificate);

    const updatedRemovedCertificates = removedCertificates.filter(
      (item) => item.driveFileId !== driveFileId
    );

    await fs.mkdir(privateDir, { recursive: true });

    await fs.writeFile(
      approvedFile,
      JSON.stringify(approvedCertificates, null, 2),
      { mode: 0o600 }
    );

    await fs.writeFile(
      removedFile,
      JSON.stringify(updatedRemovedCertificates, null, 2),
      { mode: 0o600 }
    );

    return res.json({
      message: "Certificate restored successfully.",
      certificate: restoredCertificate,
    });
  } catch (error) {
    console.error("Could not restore certificate:", error.message);

    return res.status(500).json({
      error: "Could not restore certificate.",
    });
  }
});

// Get certificates in the removed archive.
app.get("/admin/certificates/removed", async (req, res) => {
  try {
    const removedFile = path.join(
      privateDir,
      "certificates-removed.json"
    );

    let removedCertificates = [];

    try {
      removedCertificates = JSON.parse(
        await fs.readFile(removedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    return res.json(removedCertificates);
  } catch (error) {
    console.error("Could not load removed certificates:", error.message);

    return res.status(500).json({
      error: "Could not load removed certificates.",
    });
  }
});


app.put("/admin/certificates/:driveFileId/metadata", async (req, res) => {
  try {
    const { driveFileId } = req.params;
    const { title, issuer, category, issuedDate, earnedDate } = req.body;

    const reviewFile = path.join(
      privateDir,
      "certificates-pending-review.json"
    );

    const pendingCertificates = JSON.parse(
      await fs.readFile(reviewFile, "utf8")
    );

    const index = pendingCertificates.findIndex(
      (item) => item.driveFileId === driveFileId
    );

    if (index === -1) {
      return res.status(404).json({
        error: "Certificate not found in the pending review list.",
      });
    }

    const previous = pendingCertificates[index];

    // Update only fields included in the request.
    const updatedCertificate = {
      ...previous,

      title:
        typeof title === "string"
          ? title.trim()
          : previous.title,

      issuer:
        typeof issuer === "string"
          ? issuer.trim()
          : previous.issuer,

      category:
        typeof category === "string"
          ? category.trim()
          : previous.category,

      issuedDate:
        typeof issuedDate === "string"
          ? (issuedDate.trim() || null)
          : previous.issuedDate,

      earnedDate:
        typeof earnedDate === "string"
          ? (earnedDate.trim() || null)
          : previous.earnedDate,
    };

    // Recalculate review status using the updated values.
    const normalized = normalizeCertificateMetadata({
      ...updatedCertificate,
      needsReview: false,
    });

    pendingCertificates[index] = normalized;

    await fs.writeFile(
      reviewFile,
      JSON.stringify(pendingCertificates, null, 2),
      { mode: 0o600 }
    );

    return res.json({
      message: "Certificate metadata updated successfully.",
      certificate: normalized,
    });
  } catch (error) {
    console.error("Could not update certificate metadata:", error.message);

    return res.status(500).json({
      error: "Could not update certificate metadata.",
    });
  }
});



// Extract text from private PDF and image certificates.
// Results are pending review; they are not automatically published.
app.get("/drive/extract-text", async (req, res) => {
  try {
    const tokens = await readGoogleTokens();

    if (!tokens.refresh_token) {
      return res.status(401).json({
        error: "Google Drive is not authorized.",
      });
    }

    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

    if (!folderId) {
      return res.status(500).json({
        error: "Google Drive folder ID is not configured.",
      });
    }

    oauth2Client.setCredentials(tokens);

    const drive = google.drive({
      version: "v3",
      auth: oauth2Client,
    });

    // List files directly inside the configured Drive folder.
    const result = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "files(id, name, mimeType)",
      pageSize: 100,
      orderBy: "name",
    });

    // Include PDF, JPEG, and PNG certificate files.
    const certificateFiles = (result.data.files || []).filter(
      (file) =>
        file.mimeType === "application/pdf" ||
        file.mimeType === "image/jpeg" ||
        file.mimeType === "image/png"
    );

    const extractedCertificates = [];

    // Process each certificate individually.
    for (const file of certificateFiles) {
      let parser = null;
      let worker = null;

      try {
        // Download the file contents from Google Drive.
        const response = await drive.files.get(
          {
            fileId: file.id,
            alt: "media",
            supportsAllDrives: true,
          },
          {
            responseType: "arraybuffer",
          }
        );

        const fileBuffer = Buffer.from(response.data);
        let extractedText = "";

        if (file.mimeType === "application/pdf") {
          // Extract embedded text from PDF certificates.
          parser = new PDFParse({
            data: fileBuffer,
          });

          try {
            const textResult = await parser.getText();
            extractedText = textResult.text || "";

            if (!hasUsableCertificateText(extractedText)) {
              const screenshot = await parser.getScreenshot({
                scale: 3,
                imageBuffer: true,
              });
              worker = await createWorker("eng");
              try {
                await worker.setParameters({
                  tessedit_pageseg_mode: "3",
                });
                const ocrPages = [];
                for (const page of screenshot.pages || []) {
                  const ocrResult = await worker.recognize(page.data);
                  ocrPages.push(ocrResult.data.text || "");
                }
                extractedText = ocrPages.join("\n");
              } finally {
                await worker.terminate();
                worker = null;
              }
            }
          } finally {
            await parser.destroy();
            parser = null;
          }
        } else if (
          file.mimeType === "image/jpeg" ||
          file.mimeType === "image/png"
        ) {
          // Use OCR to recognize text in image certificates.
          worker = await createWorker("eng");

          try {
            const { data } = await worker.recognize(fileBuffer);
            extractedText = data.text || "";
          } finally {
            await worker.terminate();
            worker = null;
          }
        }

        // Extract candidate metadata, but keep the certificate pending review.
        const cleanedText = cleanExtractedText(extractedText);
        const titleFromFilename = path.parse(file.name).name;
        const details = extractCertificateDetails(titleFromFilename, cleanedText);

        extractedCertificates.push(
          normalizeCertificateMetadata({
            source: "Google Drive",
            driveFileId: file.id,
            titleFromFilename,
            title: details.title,
            category: details.category,
            issuer: details.issuer,
            earnedDate: details.earnedDate,
            needsReview: details.needsReview,
            mimeType: file.mimeType,
            text: cleanedText,
            status: "pending_review",
          })
        );

        console.log(`Certificate processed: ${file.name}`);
      } catch (error) {
        console.error(
          "Certificate extraction failed:",
          file.name,
          error.message
        );

        extractedCertificates.push({
          source: "Google Drive",
          titleFromFilename: path.parse(file.name).name,
          mimeType: file.mimeType,
          error: "Could not extract text from this certificate.",
          status: "extraction_failed",
        });
      } finally {
        // Clean up resources if processing failed partway through.
        if (parser) {
          try {
            await parser.destroy();
          } catch {
            // Ignore cleanup errors.
          }
        }

        if (worker) {
          try {
            await worker.terminate();
          } catch {
            // Ignore cleanup errors.
          }
        }
      }
    }

    return res.json({
      count: extractedCertificates.length,
      certificates: extractedCertificates,
    });
  } catch (error) {
    console.error(
      "Certificate text extraction failed:",
      error.message
    );

    return res.status(500).json({
      error:
        "Certificate extraction failed. Check the backend terminal.",
    });
  }
});


function extractCertificateDetails(filename, extractedText) {
  const title = String(filename || "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const text = String(extractedText || "").replace(/\s+/g, " ").trim();
  const searchableText = `${title} ${text}`.toLowerCase();

  // Category is a best-effort suggestion based on filename and extracted text.
  // It must still be checked by a person before publication.
  let category = "Other";
  if (/dean.?s award|dean.?s list|academic award/.test(searchableText)) {
    category = "Academic Awards";
  } else if (/cybersecurity|cyber security|cryptography|ethical hacking/.test(searchableText)) {
    category = "Cybersecurity";
  } else if (/\biot\b|internet of things|packet tracer/.test(searchableText)) {
    category = "IoT";
  } else if (/devops|linux|kubernetes|docker|cloud computing/.test(searchableText)) {
    category = "Cloud & DevOps";
  } else if (/python|java intermediate|programming/.test(searchableText)) {
    category = "Programming";
  } else if (/artificial intelligence|\bai\b|machine learning|generative ai/.test(searchableText)) {
    category = "AI";
  }

  const issuer =
    /networking academy/i.test(text) || /\bcisco\b/i.test(searchableText)
      ? "Cisco Networking Academy"
      : /google ai essentials|google career certificates/i.test(searchableText)
        ? "Google · Coursera"
        : /google cloud/i.test(searchableText)
          ? "Google Cloud"
          : /databricks/i.test(searchableText)
            ? "Databricks"
            : /oracle cloud|oracle university/i.test(searchableText)
              ? "Oracle University"
              : /(?:\bkode\s*\.?\s*kloud\b|linux(?:[_\s-]+for)?[_\s-]+absolute[_\s-]+beginners|ai(?:[_\s-]+powered)?[_\s-]+devops|devops[_\s-]+with[_\s-]+docker|docker[_\s-]+and[_\s-]+kubernetes|kubernetes[_\s-]+for[_\s-]+beginners|absolute[_\s-]+beginners[_\s-]+linux)/i.test(searchableText)
                ? "KodeKloud"
                : /python intermediate|java intermediate/i.test(searchableText)
                  ? "Sololearn"
                  : /cybersecurity/i.test(searchableText)
                    ? "Simplilearn"
                    : /cryptography/i.test(searchableText)
                      ? "WOLFRAM U"
                      : /dean.?s award|dean.?s list/i.test(searchableText)
                        ? "The Open University of Sri Lanka"
                        : "";

  const datePattern =
    String.raw`(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/. -]\d{1,2}[/. -]\d{4}|(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec),?\s+\d{4})`;

  const issueMatch = text.match(
    new RegExp(
      String.raw`\b(?:issued|issue date|date issued)\s*:?\s*(${datePattern})`,
      "i"
    )
  );

  const earnedMatch = text.match(
    new RegExp(
      String.raw`\b(?:completed on|completion date|date completed|earned on|awarded on|date awarded)\s*:?\s*(${datePattern})|(${datePattern})\s+(?:completion date|date completed)`,
      "i"
    )
  );

  const detectedDate =
    normalizeCertificateField(text.match(new RegExp(`(${datePattern})`, "i"))?.[1] || null);
  const issueDateCandidate = normalizeCertificateField(
    issueMatch ? issueMatch[1] : null
  );
  const earnedDate =
    normalizeCertificateField(earnedMatch ? earnedMatch[1] || earnedMatch[2] : null) ||
    issueDateCandidate ||
    detectedDate;
  const issuedDate =
    issueDateCandidate ||
    earnedDate ||
    detectedDate;

  const normalizedDates = /dean.?s\s+(?:award|list)/i.test(searchableText)
    ? {
        issuedDate: normalizeDeanAwardDate(issuedDate),
        earnedDate: normalizeDeanAwardDate(earnedDate),
      }
    : { issuedDate, earnedDate };

  const normalizedIssuer = normalizeCertificateField(issuer);

  return {
    title,
    category,
    issuer: normalizedIssuer,
    issuedDate: normalizedDates.issuedDate,
    earnedDate: normalizedDates.earnedDate,
    // Uncertain metadata stays pending for manual review.
    needsReview: !title || category === "Other" || !earnedDate || !normalizedIssuer,
  };
}


// Return approved certificates for the portfolio.
app.get("/api/certificates", async (req, res) => {
  try {
    const approvedFile = path.join(
      privateDir,
      "certificates-approved.json"
    );

    let certificates = [];

    try {
      certificates = JSON.parse(
        await fs.readFile(approvedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    const publicCertificates = certificates
      .filter(
        (certificate) =>
          certificate.status === "approved" &&
          certificate.title &&
          certificate.category
      )
      .map((certificate) => ({
        driveFileId: certificate.driveFileId,
        file: `/api/certificates/${encodeURIComponent(certificate.driveFileId)}/file`,
        title: certificate.title,
        category: certificate.category,
        issuer: certificate.issuer,
        issuedDate: certificate.issuedDate,
        earnedDate: certificate.earnedDate,
        mimeType: certificate.mimeType,
      }));

    res.set("Cache-Control", "no-store");
    return res.json(publicCertificates);
  } catch (error) {
    console.error("Could not load approved certificates:", error.message);

    return res.status(500).json({
      error: "Could not load approved certificates.",
    });
  }
});


// Securely serve certificate files only when they are approved.
app.get("/api/certificates/:driveFileId/file", async (req, res) => {
  try {
    const { driveFileId } = req.params;

    const approvedFile = path.join(
      privateDir,
      "certificates-approved.json"
    );

    let approvedCertificates = [];

    try {
      approvedCertificates = JSON.parse(
        await fs.readFile(approvedFile, "utf8")
      ).map(normalizeCertificateMetadata);
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({
          error: "Approved certificate not found.",
        });
      }
      throw error;
    }

    const certificate = approvedCertificates.find(
      (item) =>
        item.driveFileId === driveFileId &&
        item.status === "approved"
    );

    if (!certificate) {
      return res.status(404).json({
        error: "Certificate is not approved or does not exist.",
      });
    }

    const allowedMimeTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
    ];

    if (!allowedMimeTypes.includes(certificate.mimeType)) {
      return res.status(415).json({
        error: "Unsupported certificate file type.",
      });
    }

    const tokens = await readGoogleTokens();

    if (!tokens.refresh_token) {
      return res.status(401).json({
        error: "Google Drive is not authorized.",
      });
    }

    oauth2Client.setCredentials(tokens);

    const drive = google.drive({
      version: "v3",
      auth: oauth2Client,
    });

    const response = await drive.files.get(
      {
        fileId: driveFileId,
        alt: "media",
        supportsAllDrives: true,
      },
      {
        responseType: "arraybuffer",
      }
    );

    res.set("Content-Type", certificate.mimeType);
    res.set("Content-Disposition", "inline");
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");

    return res.send(Buffer.from(response.data));
  } catch (error) {
    console.error("Could not serve certificate file:", error.message);

    return res.status(500).json({
      error: "Could not retrieve certificate file.",
    });
  }
});



app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);

  // Run once shortly after the server starts.
  setTimeout(() => {
    checkForNewCertificates();
  }, 5000);

  // Check Google Drive every five minutes.
  setInterval(() => {
    checkForNewCertificates();
  }, DRIVE_CHECK_INTERVAL);

  console.log("Automatic certificate checking is enabled.");
});
