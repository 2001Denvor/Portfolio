
import { useCallback, useEffect, useState } from "react";
import "./CertificateAdmin.css";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

function getDateInputValue(dateValue) {
  if (!dateValue || /^\d{4}$/.test(String(dateValue).trim())) return "";

  const date = new Date(dateValue);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function getYearInputValue(dateValue) {
  const value = String(dateValue || "").trim();
  return /^\d{4}$/.test(value) ? value : "";
}

function getDisplayCertificateTitle(title) {
  return String(title || "")
    .replace(
      /\s+(?:certificate\s+)?[a-z0-9._-]+(?:[-\s]+(?:gmail|outlook|yahoo)[-\s]+com)\b.*$/i,
      ""
    )
    .replace(/\s+[0-9a-f]{8}-[0-9a-f-]{27,}$/i, "")
    .trim();
}

function formatCertificateDate(dateValue) {
  if (
    dateValue === null ||
    dateValue === undefined ||
    String(dateValue).trim() === ""
  ) {
    return "Not set";
  }

  const value = String(dateValue).trim();

  if (/^\d{4}$/.test(value)) return value;

  // Handle dates such as 6th May 2025.
  const cleanedValue = value.replace(
    /(\d{1,2})(st|nd|rd|th)/gi,
    "$1"
  );

  const parsedDate = new Date(cleanedValue);

  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return parsedDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function CertificateAdmin({ certificates = [], setCertificates }) {
  const [approvedCount, setApprovedCount] = useState(0);
  const [approvedCertificates, setApprovedCertificates] = useState([]);
  const [removedCertificates, setRemovedCertificates] = useState([]);
  const [removedLoading, setRemovedLoading] = useState(true);
  const [restoringId, setRestoringId] = useState(null);
  const [permanentlyDeletingId, setPermanentlyDeletingId] = useState(null);
  const [approvedLoading, setApprovedLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [approvedSearchTerm, setApprovedSearchTerm] = useState("");
  const [approvedCategory, setApprovedCategory] = useState("All");
  const [pendingCertificates, setPendingCertificates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // Admin authentication
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [title, setTitle] = useState("");
  const [issuer, setIssuer] = useState("");
  const [category, setCategory] = useState("AI");
  const [date, setDate] = useState("");

  const loadPendingCertificates = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
          const response = await fetch(
      `${API_BASE_URL}/admin/certificates/pending`,
      {
        credentials: "include",
      }
    );
      if (!response.ok) {
        throw new Error("Could not load pending certificates.");
      }

      const data = await response.json();
      setPendingCertificates(data.certificates || []);
    } catch (err) {
      setError(err.message || "Failed to connect to the backend.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleLogin(event) {
  event.preventDefault();

  setLoggingIn(true);
  setLoginError("");

  try {
    const response = await fetch(`${API_BASE_URL}/admin/login`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Login failed.");
    }

    setAuthenticated(true);
    setPassword("");
  } catch (err) {
    setLoginError(err.message || "Could not log in.");
  } finally {
    setLoggingIn(false);
  }
}

async function handleLogout() {
  try {
    await fetch(`${API_BASE_URL}/admin/logout`, {
      method: "POST",
      credentials: "include",
    });
  } catch (err) {
    console.error("Logout error:", err);
  } finally {
    setAuthenticated(false);
    setPassword("");
  }
}

  // Check whether an admin session already exists
useEffect(() => {
  let active = true;

  async function checkSession() {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/session`, {
        credentials: "include",
      });

      if (active) {
        setAuthenticated(response.ok);
      }
    } catch {
      if (active) {
        setAuthenticated(false);
      }
    } finally {
      if (active) {
        setAuthChecking(false);
      }
    }
  }

  checkSession();

  return () => {
    active = false;
  };
}, []);

useEffect(() => {
  if (!authenticated) return;

  loadPendingCertificates();
  loadApprovedCount();
  loadRemovedCertificates();

  const interval = setInterval(() => {
    // Don't refresh the list while editing certificate details.
    if (editingId === null) {
      loadPendingCertificates();
    }
  }, 30000);

  return () => clearInterval(interval);
}, [authenticated, loadPendingCertificates, editingId]);

  

async function loadApprovedCount() {
  setApprovedLoading(true);

  try {
    const response = await fetch(
    `${API_BASE_URL}/admin/certificates/approved`,
    {
      credentials: "include",
    }
  );

    if (!response.ok) {
      throw new Error("Could not load approved certificates.");
    }

    const data = await response.json();
    const certificates = Array.isArray(data) ? data : [];

    setApprovedCertificates(certificates);
    setApprovedCount(certificates.length);
  } catch (err) {
    setError(err.message || "Could not load approved certificates.");
  } finally {
    setApprovedLoading(false);
  }
}

async function loadRemovedCertificates() {
  setRemovedLoading(true);

  try {
    const response = await fetch(
    `${API_BASE_URL}/admin/certificates/removed`,
    {
      credentials: "include",
    }
  );

    if (!response.ok) {
      throw new Error("Could not load removed certificates.");
    }

    const data = await response.json();

    setRemovedCertificates(
      Array.isArray(data) ? data : []
    );
  } catch (err) {
    setError(err.message || "Could not load removed certificates.");
  } finally {
    setRemovedLoading(false);
  }
}

function startEditing(certificate) {
  setEditingId(certificate.driveFileId);
  setEditForm({
    title: certificate.title || certificate.titleFromFilename || "",
    issuer: certificate.issuer || "",
    category: certificate.category || "AI",
    issuedDate: certificate.issuedDate || "",
    issuedDatePicker: getDateInputValue(certificate.issuedDate),
    issuedYear: getYearInputValue(certificate.issuedDate),
    earnedDate: certificate.earnedDate || "",
    earnedDatePicker: getDateInputValue(certificate.earnedDate),
    earnedYear: getYearInputValue(certificate.earnedDate),
  });
  setMessage("");
  setError("");
}

async function saveMetadata(driveFileId) {
  setSavingEdit(true);
  setMessage("");
  setError("");

  try {
    const response = await fetch(
  `${API_BASE_URL}/admin/certificates/${encodeURIComponent(driveFileId)}/metadata`,
  {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(editForm),
  }
);

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not save certificate details.");
    }

    setMessage(`Updated: ${data.certificate?.title || "Certificate"}`);
    setEditingId(null);
    await loadPendingCertificates();
  } catch (err) {
    setError(err.message || "Could not save certificate details.");
  } finally {
    setSavingEdit(false);
  }
}

  async function handleApprove(driveFileId) {
    if (!driveFileId) {
      setError("This certificate has no Drive file ID.");
      return;
    }

    setApprovingId(driveFileId);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
      `${API_BASE_URL}/admin/certificates/${encodeURIComponent(
        driveFileId
      )}/approve`,
      {
        method: "POST",
        credentials: "include",
      }
    );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Certificate approval failed.");
      }

      setMessage(`Approved: ${data.certificate?.title || "Certificate"}`);
      // Reload the public approved certificates from the backend.
const publicResponse = await fetch(
  `${API_BASE_URL}/api/certificates`
);

if (!publicResponse.ok) {
  throw new Error("Could not refresh public certificates.");
}

const publicData = await publicResponse.json();

const approvedCertificates = Array.isArray(publicData)
  ? publicData
  : Array.isArray(publicData.certificates)
  ? publicData.certificates
  : [];

// Synchronise the main portfolio and Certificate Gallery.
if (typeof setCertificates === "function") {
  const formattedCertificates = approvedCertificates.map(
    (certificate) => ({
      ...certificate,
      id: certificate.driveFileId || certificate.id,
      file: certificate.file
        ? certificate.file.startsWith("http")
          ? certificate.file
          : `${API_BASE_URL}${certificate.file}`
        : "",
      date:
        certificate.earnedDate ||
        certificate.issuedDate ||
        "",
      addedAt:
        certificate.approvedAt ||
        certificate.earnedDate ||
        certificate.issuedDate ||
        "",
    })
  );

  setCertificates(formattedCertificates);
}

// Refresh Admin Panel information.
await Promise.all([
  loadApprovedCount(),
  loadRemovedCertificates(),
]);
    } catch (err) {
      setError(err.message || "Could not approve the certificate.");
    } finally {
      setApprovingId(null);
    }
  }

  async function refreshPublicCertificates() {
  const response = await fetch(
    `${API_BASE_URL}/api/certificates`
  );

  if (!response.ok) {
    throw new Error("Could not refresh public certificates.");
  }

  const data = await response.json();

  const publicCertificates = Array.isArray(data)
    ? data
    : Array.isArray(data.certificates)
    ? data.certificates
    : [];

  const formattedCertificates = publicCertificates.map(
    (certificate) => ({
      ...certificate,
      id: certificate.driveFileId || certificate.id,
      file: certificate.file
        ? certificate.file.startsWith("http")
          ? certificate.file
          : `${API_BASE_URL}${certificate.file}`
        : "",
      date:
        certificate.earnedDate ||
        certificate.issuedDate ||
        "",
      addedAt:
        certificate.approvedAt ||
        certificate.earnedDate ||
        certificate.issuedDate ||
        "",
    })
  );

  if (typeof setCertificates === "function") {
    setCertificates(formattedCertificates);
  }
}

  const handleDeleteApproved = async (driveFileId, certificateTitle) => {
  const confirmed = window.confirm(
    `Are you sure you want to remove "${certificateTitle}" from the approved certificates?`
  );

  if (!confirmed) return;

  try {
    setDeletingId(driveFileId);
    setError("");
    setMessage("");

    const response = await fetch(
      `${API_BASE_URL}/admin/certificates/${encodeURIComponent(
        driveFileId
      )}/approved`,
      {
      
        method: "DELETE",
        credentials: "include",
      }
      
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not delete certificate.");
    }

    await Promise.all([
  loadApprovedCount(),
  loadRemovedCertificates(),
  refreshPublicCertificates(),
]);

setMessage("Approved certificate removed successfully.");
  } catch (error) {
    setError(error.message);
  } finally {
    setDeletingId(null);
  }
};

const handleRestore = async (driveFileId, certificateTitle) => {
  const confirmed = window.confirm(
    `Restore "${certificateTitle}" to Approved Certificates?`
  );

  if (!confirmed) return;

  try {
    setRestoringId(driveFileId);
    setError("");
    setMessage("");

    const response = await fetch(
      `${API_BASE_URL}/admin/certificates/${encodeURIComponent(
        driveFileId
      )}/restore`,
      {
        method: "POST",
        credentials: "include",
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not restore certificate.");
    }

    await Promise.all([
  loadApprovedCount(),
  loadRemovedCertificates(),
  refreshPublicCertificates(),
]);

    setMessage("Certificate restored successfully.");
  } catch (error) {
    setError(error.message);
  } finally {
    setRestoringId(null);
  }
};


const handlePermanentDelete = async (driveFileId, certificateTitle) => {
  const confirmed = window.confirm(
    `Permanently delete "${certificateTitle}" from the portfolio archive? This cannot be undone. The original Google Drive file will remain untouched.`
  );

  if (!confirmed) return;

  try {
    setPermanentlyDeletingId(driveFileId);
    setError("");
    setMessage("");

    const response = await fetch(
      `${API_BASE_URL}/admin/certificates/${encodeURIComponent(
        driveFileId
      )}/removed`,
      {
        method: "DELETE",
        credentials: "include",
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Could not permanently delete certificate."
      );
    }

    await loadRemovedCertificates();

    setMessage(
      `"${certificateTitle}" permanently deleted from the portfolio archive.`
    );
  } catch (error) {
    setError(error.message || "Could not permanently delete certificate.");
  } finally {
    setPermanentlyDeletingId(null);
  }
};


  function handleSubmit(event) {
    event.preventDefault();

    const newCertificate = {
      title,
      issuer,
      category,
      date,
      file: "",
    };

    if (typeof setCertificates === "function") {
      setCertificates([...certificates, newCertificate]);
    }

    setTitle("");
    setIssuer("");
    setCategory("AI");
    setDate("");
    setMessage(
      "Added to temporary React state. This does not save it to the backend."
    );
  }

if (authChecking) {
  return (
    <main className="certificate-admin">
      <p>Checking admin session...</p>
    </main>
  );
}

if (!authenticated) {
  return (
    <main className="certificate-admin admin-login">
      <h1>Admin Login</h1>
      <p>Sign in to manage certificates.</p>

      <form onSubmit={handleLogin}>
        <label htmlFor="admin-password">Admin password</label>

        <div className="password-input-wrapper">
  <input
    type={showPassword ? "text" : "password"}
    placeholder="Enter password"
    value={password}
    onChange={(e) => setPassword(e.target.value)}
  />

  <button
    type="button"
    className="password-toggle"
    onClick={() => setShowPassword((prev) => !prev)}
    aria-label={showPassword ? "Hide password" : "Show password"}
  >
    {showPassword ? "🙈" : "👁"}
  </button>
</div>

        {loginError && <p role="alert">{loginError}</p>}

        <button type="submit" disabled={loggingIn}>
          {loggingIn ? "Signing in..." : "Log in"}
        </button>
      </form>
    </main>
  );
}

  return (
    <main className="certificate-admin">
      <h1>Certificate Admin</h1>
      <button type="button" onClick={handleLogout}>
        Log out
      </button>
      <p>Review certificates detected in Google Drive.</p>

      <div className="admin-stats">
  <div className="admin-stat-card">
    <span className="admin-stat-icon">🕒</span>
    <h3>Pending Certificates</h3>
    <p className="admin-stat-number">
      {loading ? "..." : pendingCertificates.length}
    </p>
  </div>

      <div className="admin-stat-card">
        <span className="admin-stat-icon">✅</span>
        <h3>Approved Certificates</h3>
        <p className="admin-stat-number">
          {approvedLoading ? "..." : approvedCount}
        </p>
      </div>

      <div className="admin-stat-card">
        <span className="admin-stat-icon">⚠️</span>
        <h3>Needs Review</h3>
        <p className="admin-stat-number">
          {loading
            ? "..."
            : pendingCertificates.filter((certificate) => certificate.needsReview).length}
        </p>
      </div>
    </div>

      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}

      <section>
        <h2>Pending Certificates</h2>

        <input
                    type="search"
                    placeholder="Search by title, issuer, or category..."
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    aria-label="Search pending certificates"
        />


        {loading ? (
          <p>Loading certificates...</p>
        ) : pendingCertificates.length === 0 ? (
          <p>No pending certificates found.</p>
        ) : (

          <div>
            {pendingCertificates
              .filter((certificate) =>
                `${certificate.title || certificate.titleFromFilename || ""} ${
                  certificate.issuer || ""
                } ${certificate.category || ""}`
                  .toLowerCase()
                  .includes(searchTerm.toLowerCase())
              )
              .map((certificate) => (

                <article
                  key={certificate.driveFileId}
                  className="pending-certificate"
                >

                  <h3>
                    {getDisplayCertificateTitle(
                      certificate.title || certificate.titleFromFilename
                    )}
                  </h3>
                  <p>Category: {certificate.category || "Not set"}</p>
                  <p>Issuer: {certificate.issuer || "Not set"}</p>
                  <p>
                    Earned date: {formatCertificateDate(certificate.earnedDate)}

                  </p>
                  <p>
                    Issue date: {formatCertificateDate(certificate.issuedDate)}
                  </p>

                  <div className="certificate-actions">
                    {editingId !== certificate.driveFileId && (
                      <span
                        className={`review-status ${
                          certificate.needsReview ? "needs-review" : "ready-review"
                        }`}
                      >
                        {certificate.needsReview
                          ? "Needs Review"
                          : "Ready for Approval"}
                      </span>
                    )}

                    {editingId === certificate.driveFileId ? (
                  <div className="metadata-edit-form">
                    <label>
                      Title
                      <input
                        value={editForm.title}
                        onChange={(e) =>
                          setEditForm({ ...editForm, title: e.target.value })
                        }
                      />
                    </label>

                    <label>
                      Issuer
                      <input
                        value={editForm.issuer}
                        onChange={(e) =>
                          setEditForm({ ...editForm, issuer: e.target.value })
                        }
                      />
                    </label>

                    <label>
                      Category
                      <select
                        value={editForm.category}
                        onChange={(e) =>
                          setEditForm({ ...editForm, category: e.target.value })
                        }
                      >
                        <option value="AI">AI</option>
                        <option value="Cloud & DevOps">Cloud & DevOps</option>
                        <option value="Programming">Programming</option>
                        <option value="Cybersecurity">Cybersecurity</option>
                        <option value="Academic Awards">Academic Awards</option>
                        <option value="IoT">IoT</option>
                        <option value="Other">Other</option>
                      </select>
                    </label>

                    <label>
                      Issue date
                      <input
                        type="date"
                        value={editForm.issuedDatePicker || ""}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            issuedDate: e.target.value,
                            issuedDatePicker: e.target.value,
                            issuedYear: "",
                          })
                        }
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="\d{4}"
                        maxLength="4"
                        placeholder="Or year only, e.g. 2023"
                        value={editForm.issuedYear || ""}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            issuedDate: e.target.value,
                            issuedDatePicker: "",
                            issuedYear: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label>
                      Earned date
                      <input
                        type="date"
                        value={editForm.earnedDatePicker || ""}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            earnedDate: e.target.value,
                            earnedDatePicker: e.target.value,
                            earnedYear: "",
                          })
                        }
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="\d{4}"
                        maxLength="4"
                        placeholder="Or year only, e.g. 2023"
                        value={editForm.earnedYear || ""}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            earnedDate: e.target.value,
                            earnedDatePicker: "",
                            earnedYear: e.target.value,
                          })
                        }
                        required
                      />
                    </label>

                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => saveMetadata(certificate.driveFileId)}
                    >
                      {savingEdit ? "Saving..." : "Save Details"}
                    </button>

                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  
                  <button
                    type="button"
                    onClick={() => startEditing(certificate)}
                  >
                    Edit Metadata
                  </button>
                    )}

                  {editingId !== certificate.driveFileId && (
                    <button
                      type="button"
                      onClick={() => handleApprove(certificate.driveFileId)}
                      disabled={
                        !certificate.driveFileId ||
                        certificate.needsReview ||
                        !certificate.title ||
                        !certificate.category ||
                        !certificate.earnedDate ||
                        approvingId !== null
                      }
                    >
                      {approvingId === certificate.driveFileId
                        ? "Approving..."
                        : "Approve"}
                    </button>
                  )}
                  </div>
                </article>
              ))}
          </div>
        )}

      
      </section>


      {/* Approved Certificates */}
      <section className="approved-certificates-section">
        <h2>Approved Certificates</h2>

        <div className="approved-filters">
            <input
              type="search"
              placeholder="Search approved certificates..."
              value={approvedSearchTerm}
              onChange={(event) => setApprovedSearchTerm(event.target.value)}
              aria-label="Search approved certificates"
            />

        <select
          value={approvedCategory}
          onChange={(event) => setApprovedCategory(event.target.value)}
          aria-label="Filter approved certificates by category"
        >
          <option value="All">All Categories</option>
          <option value="AI">AI</option>
          <option value="Cloud & DevOps">Cloud & DevOps</option>
          <option value="Programming">Programming</option>
          <option value="Cybersecurity">Cybersecurity</option>
          <option value="Academic Awards">Academic Awards</option>
          <option value="IoT">IoT</option>
          <option value="Other">Other</option>
        </select>
      </div>


        {approvedLoading ? (
          <p>Loading approved certificates...</p>
        ) : approvedCertificates.length === 0 ? (
          <p>No approved certificates found.</p>
        ) : (
          <div>
                        {approvedCertificates
              .filter((certificate) => {
                const search = approvedSearchTerm.toLowerCase();

                const matchesSearch = `${certificate.title || ""} ${
                  certificate.issuer || ""
                } ${certificate.category || ""}`
                  .toLowerCase()
                  .includes(search);

                const matchesCategory =
                  approvedCategory === "All" ||
                  certificate.category === approvedCategory;

                return matchesSearch && matchesCategory;
              })
              .map((certificate, index) => (
              <article
                key={`${certificate.title}-${index}`}
                className="pending-certificate approved-certificate"
              >
                <h3>
                  {getDisplayCertificateTitle(certificate.title)}
                </h3>

                <p>Category: {certificate.category || "Not set"}</p>
                <p>Issuer: {certificate.issuer || "Not set"}</p>
                <p>
                  Earned date:{" "}
                  {formatCertificateDate(
                    certificate.earnedDate || certificate.earned_date
                  )}
                </p>

                <p>
                  Issue date:{" "}
                  {formatCertificateDate(
                    certificate.issuedDate || certificate.issued_date
                  )}
                </p>

                <span className="review-status ready-review">
                  Approved
                </span>
                
                <button
                  type="button"
                  className="delete-certificate-btn"
                  onClick={() =>
                    handleDeleteApproved(
                      certificate.driveFileId,
                      certificate.title
                    )
                  }
                  disabled={deletingId === certificate.driveFileId}
                >
                  {deletingId === certificate.driveFileId
                    ? "Deleting..."
                    : "Delete"}
                </button>

              </article>
            ))}
          </div>
        )}
     
      </section>

              {/* Removed Certificates */}
      <section className="removed-certificates-section">
        <h2>Removed Certificates</h2>

        {removedLoading ? (
          <p>Loading removed certificates...</p>
        ) : removedCertificates.length === 0 ? (
          <p>No removed certificates.</p>
        ) : (
          <div>
            {removedCertificates.map((certificate, index) => (
              <article
                key={`${certificate.driveFileId}-${index}`}
                className="pending-certificate removed-certificate"
              >
                <h3>{getDisplayCertificateTitle(certificate.title)}</h3>

                <p>Category: {certificate.category || "Not set"}</p>
                <p>Issuer: {certificate.issuer || "Not set"}</p>

                <p>
                  Earned date:{" "}
                  {formatCertificateDate(
                    certificate.earnedDate || certificate.earned_date
                  )}
                </p>

                <p>
                  Removed date:{" "}
                  {formatCertificateDate(certificate.removedAt)}
                </p>

                <button
                  type="button"
                  className="restore-certificate-btn"
                  onClick={() =>
                    handleRestore(
                      certificate.driveFileId,
                      certificate.title
                    )
                  }
                  disabled={restoringId === certificate.driveFileId}
                >
                  {restoringId === certificate.driveFileId
                    ? "Restoring..."
                    : "Restore"}
                </button>


                <button
                  type="button"
                  className="delete-certificate-btn"
                  onClick={() =>
                    handlePermanentDelete(
                      certificate.driveFileId,
                      certificate.title
                    )
                  }
                  disabled={
                    permanentlyDeletingId === certificate.driveFileId ||
                    restoringId === certificate.driveFileId
                  }
                >
                  {permanentlyDeletingId === certificate.driveFileId
                    ? "Permanently Deleting..."
                    : "Permanently Delete"}
                </button>


              </article>
            ))}
          </div>
        )}
      </section>

    </main>

  );
}

export default CertificateAdmin;
