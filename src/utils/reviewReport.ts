/**
 * The Phase 13 independent review is shipped as a static text file from
 * public/reports/. Building the URL from BASE_URL keeps it working both on the
 * dev server ("/") and under the GitHub Pages sub-path ("/Hamid-ravanplus/").
 */
const REPORT_FILE = 'reports/RavanPlus_Phase13_Independent_Review_FA.txt';

const base = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export const REVIEW_REPORT_URL = `${base}${REPORT_FILE}`;

export const REVIEW_REPORT_FILENAME = 'RavanPlus_Phase13_Independent_Review_FA.txt';
