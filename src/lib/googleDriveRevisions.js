const DRIVE_API = "https://www.googleapis.com/drive/v3";
const MAX_SNAPSHOTS = 25;

function extractFileId(value) {
  const input = value.trim();
  if (!input) throw new Error("Enter a Google Docs link or file ID.");

  if (/^[A-Za-z0-9_-]+$/.test(input)) return input;

  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error("Enter a valid Google Docs link or file ID.");
  }
  if (!/(^|\.)google\.com$/i.test(url.hostname)) {
    throw new Error("Use a Google Docs or Drive link.");
  }

  const pathMatch = url.pathname.match(/\/(?:document|spreadsheets|presentation|file)\/(?:u\/\d+\/)?d\/([^/]+)/);
  const fileId = pathMatch?.[1] || url.searchParams.get("id");
  if (!fileId || !/^[A-Za-z0-9_-]+$/.test(fileId)) {
    throw new Error("The Google Docs link does not contain a valid file ID.");
  }
  return fileId;
}

function sampleRevisions(revisions, maximum = MAX_SNAPSHOTS) {
  if (revisions.length <= maximum) return revisions;
  return Array.from({ length: maximum }, (_, index) => {
    const revisionIndex = Math.round(index * (revisions.length - 1) / (maximum - 1));
    return revisions[revisionIndex];
  });
}

async function driveRequest(url, providerToken) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error("Your Google Drive connection expired or lacks permission. Reconnect Google Drive and try again.");
  }
  if (!response.ok) {
    throw new Error(`Google Drive could not provide this document (${response.status}). Check the link and try again.`);
  }
  return response;
}

async function fetchRevisionText(fileId, revision, providerToken) {
  const exportUrl = revision.exportLinks?.["text/plain"];
  if (exportUrl) {
    const exportHost = new URL(exportUrl).hostname.toLowerCase();
    if (exportHost.endsWith(".google.com") || exportHost.endsWith(".googleapis.com")) {
      return (await driveRequest(exportUrl, providerToken)).text();
    }
  }

  const revisionUrl = `${DRIVE_API}/files/${encodeURIComponent(fileId)}/revisions/${encodeURIComponent(revision.id)}?alt=media`;
  return (await driveRequest(revisionUrl, providerToken)).text();
}

async function listRevisions(fileId, providerToken) {
  const revisions = [];
  let pageToken;
  do {
    const url = new URL(`${DRIVE_API}/files/${encodeURIComponent(fileId)}/revisions`);
    url.searchParams.set("pageSize", "1000");
    url.searchParams.set("fields", "nextPageToken,revisions(id,modifiedTime,exportLinks)");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await driveRequest(url, providerToken);
    const page = await response.json();
    revisions.push(...(page.revisions || []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return revisions;
}

export async function fetchGoogleDocRevisions(documentUrl, providerToken) {
  if (!providerToken) {
    throw new Error("Connect Google Drive before importing a document.");
  }

  const fileId = extractFileId(documentUrl);
  const nameUrl = new URL(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`);
  nameUrl.searchParams.set("fields", "name");
  const [nameResponse, allRevisions] = await Promise.all([
    driveRequest(nameUrl, providerToken),
    listRevisions(fileId, providerToken),
  ]);
  const { name } = await nameResponse.json();
  const revisionsById = new Map(
    allRevisions
      .filter((revision) => revision.id && Number.isFinite(Date.parse(revision.modifiedTime)))
      .map((revision) => [revision.id, revision]),
  );
  const revisions = [...revisionsById.values()]
    .sort((left, right) => Date.parse(left.modifiedTime) - Date.parse(right.modifiedTime));
  const distinctTimes = new Set(revisions.map((revision) => Date.parse(revision.modifiedTime)));

  if (distinctTimes.size < 2) {
    throw new Error("This document needs at least 2 distinct saved revisions over time before it can be imported.");
  }

  const sampledRevisions = sampleRevisions(revisions);
  const firstTime = Date.parse(revisions[0].modifiedTime);
  const title = name?.trim().slice(0, 180) || "Imported Google Doc";
  const snapshots = [];
  let finalBody = "";
  for (const revision of sampledRevisions) {
    const text = (await fetchRevisionText(fileId, revision, providerToken)).trim();
    finalBody = text;
    snapshots.push({
      timestamp_sec: Math.max(0, Math.floor((Date.parse(revision.modifiedTime) - firstTime) / 1000)),
      text: `${title}${text ? `\n\n${text}` : ""}`,
      revision_id: revision.id,
      revision_time: revision.modifiedTime,
    });
  }

  if (!finalBody) {
    throw new Error("The latest Google Docs revision is empty and cannot be imported.");
  }
  return {
    title,
    body: finalBody,
    snapshots,
    revisionCount: revisions.length,
  };
}
