/**
 * Turns a PDF layout (core/pdf-layout) into a PDF file with jsPDF, and draws one page of it on a
 * canvas for the preview. jsPDF is loaded only when it is needed.
 * @module ui/pdf-render
 */
import { stripMarks } from './i18n/i18n.js';

/**
 * @typedef {import('../core/pdf-layout.js').Op} Op
 * @typedef {import('../core/pdf-layout.js').Font} Font
 * @typedef {typeof import('jspdf').jsPDF} JsPdf
 */

/** One point in mm. */
const PT = 25.4 / 72;
/** Fonts on screen that look like the PDF's standard fonts. */
const SCREEN_FONTS = {
  times: '"Times New Roman", Times, serif',
  helvetica: 'Helvetica, Arial, sans-serif',
  courier: '"Courier New", Courier, monospace',
};
const A4 = { unit: 'mm', format: 'a4' };

/** @returns {Promise<JsPdf>} */
export async function loadPdfMaker() {
  return (await import('jspdf')).jsPDF;
}

/**
 * Text widths as the PDF will have them.
 * @param {JsPdf} JsPDF
 * @returns {import('../core/pdf-layout.js').Measure}
 */
export function measurer(JsPDF) {
  const doc = new JsPDF(A4);
  return (text, font) => {
    doc.setFont(font.font, font.fontStyle);
    doc.setFontSize(font.size);
    return doc.getTextWidth(stripMarks(text));
  };
}

/**
 * @param {JsPdf} JsPDF
 * @param {{pages: Op[][]}} layout
 * @param {Record<string, string>} images data URLs by image key
 * @returns {Blob} application/pdf
 */
export function renderPdf(JsPDF, layout, images) {
  const doc = new JsPDF(A4);
  layout.pages.forEach((ops, i) => {
    if (i) doc.addPage();
    for (const op of ops) drawPdfOp(doc, op, images);
  });
  return doc.output('blob');
}

function drawPdfOp(doc, op, images) {
  switch (op.kind) {
    case 'text':
      doc.setFont(op.font, op.fontStyle);
      doc.setFontSize(op.size);
      doc.setTextColor(op.color);
      // While translating, texts carry invisible marks the PDF fonts can't draw.
      doc.text(stripMarks(op.text), op.x, op.y, { align: op.align || 'left' });
      break;
    case 'rect': {
      const style = paint(doc, op.fill, op.stroke ?? null, op.lineWidth);
      if (!style) break;
      if (op.radius) doc.roundedRect(op.x, op.y, op.w, op.h, op.radius, op.radius, style);
      else doc.rect(op.x, op.y, op.w, op.h, style);
      break;
    }
    case 'line':
      doc.setDrawColor(op.color);
      doc.setLineWidth(0.3);
      doc.line(op.x1, op.y1, op.x2, op.y2);
      break;
    case 'circle': {
      const style = paint(doc, op.fill, op.stroke);
      if (style) doc.circle(op.x, op.y, op.r, style);
      break;
    }
    case 'group':
      doc.saveGraphicsState();
      if (op.rot) doc.setCurrentTransformationMatrix(turnAbout(doc, op));
      if (op.clip) {
        const c = op.clip;
        if (c.round) doc.ellipse(c.x + c.w / 2, c.y + c.h / 2, c.w / 2, c.h / 2, null);
        else doc.rect(c.x, c.y, c.w, c.h, null);
        doc.clip();
        doc.discardPath();
      }
      for (const child of op.ops) drawPdfOp(doc, child, images);
      doc.restoreGraphicsState();
      break;
    case 'image': {
      const url = images[op.key];
      if (url)
        doc.addImage(
          url,
          url.startsWith('data:image/png') ? 'PNG' : 'JPEG',
          op.x,
          op.y,
          op.w,
          op.h,
        );
      break;
    }
  }
}

/** Set fill and line colours; the jsPDF style for them, or null when nothing shows. */
function paint(doc, fill, stroke, lineWidth = 0.2) {
  if (fill) doc.setFillColor(fill);
  if (stroke) {
    doc.setDrawColor(stroke);
    doc.setLineWidth(lineWidth);
  }
  return fill && stroke ? 'FD' : fill ? 'F' : stroke ? 'S' : null;
}

/**
 * The PDF matrix that turns a group clockwise by `rot` degrees about its middle. PDF space is in
 * points with y up, so the page's clockwise turn is a counter-clockwise one there.
 * @param {InstanceType<JsPdf>} doc
 * @param {{rot: number, cx: number, cy: number}} group
 */
function turnAbout(doc, { rot, cx, cy }) {
  const k = doc.internal.scaleFactor;
  const x = cx * k;
  const y = (doc.internal.pageSize.getHeight() - cy) * k;
  const a = (-rot * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return new doc.Matrix(cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y);
}

/**
 * Draw one page for the preview.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Op[]} ops
 * @param {number} scale pixels per mm
 * @param {Record<string, CanvasImageSource>} images by image key
 */
export function drawPage(ctx, ops, scale, images) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.scale(scale, scale);
  for (const op of ops) drawCanvasOp(ctx, op, images);
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Op} op
 * @param {Record<string, CanvasImageSource>} images
 */
function drawCanvasOp(ctx, op, images) {
  switch (op.kind) {
    case 'text': {
      const italic = op.fontStyle.endsWith('italic') ? 'italic ' : '';
      const bold = op.fontStyle.startsWith('bold') ? 'bold ' : '';
      ctx.font = `${italic}${bold}${op.size * PT}px ${SCREEN_FONTS[op.font]}`;
      ctx.fillStyle = op.color;
      ctx.textAlign = op.align || 'left';
      ctx.fillText(op.text, op.x, op.y);
      break;
    }
    case 'rect':
      ctx.beginPath();
      if (op.radius) ctx.roundRect(op.x, op.y, op.w, op.h, op.radius);
      else ctx.rect(op.x, op.y, op.w, op.h);
      fillStroke(ctx, op.fill, op.stroke ?? null, op.lineWidth);
      break;
    case 'line':
      ctx.strokeStyle = op.color;
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.moveTo(op.x1, op.y1);
      ctx.lineTo(op.x2, op.y2);
      ctx.stroke();
      break;
    case 'circle':
      ctx.beginPath();
      ctx.arc(op.x, op.y, op.r, 0, 2 * Math.PI);
      fillStroke(ctx, op.fill, op.stroke);
      break;
    case 'group':
      ctx.save();
      ctx.translate(op.cx, op.cy);
      ctx.rotate((op.rot * Math.PI) / 180);
      ctx.translate(-op.cx, -op.cy);
      if (op.clip) {
        const c = op.clip;
        ctx.beginPath();
        if (c.round) ctx.ellipse(c.x + c.w / 2, c.y + c.h / 2, c.w / 2, c.h / 2, 0, 0, 2 * Math.PI);
        else ctx.rect(c.x, c.y, c.w, c.h);
        ctx.clip();
      }
      for (const child of op.ops) drawCanvasOp(ctx, child, images);
      ctx.restore();
      break;
    case 'image':
      if (images[op.key]) ctx.drawImage(images[op.key], op.x, op.y, op.w, op.h);
      break;
  }
}

function fillStroke(ctx, fill, stroke, lineWidth = 0.2) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}
