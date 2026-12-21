import JSZip from "jszip";

export interface ColumnChartSpec {
  title: string;
  sheetName: string;
  categories: string[];
  categoryRange: string; // e.g. $A$10:$A$13
  series: {
    name: string;
    nameCell: string; // e.g. $B$9
    valueRange: string; // e.g. $B$10:$B$13
    values: number[];
    colorHex: string; // 6-char hex without #
  }[];
  anchor: {
    fromCol: number;
    fromRow: number;
    toCol: number;
    toRow: number;
  };
}

export interface DoughnutChartSpec {
  title: string;
  sheetName: string;
  categories: string[];
  categoryRange: string;
  valueRange: string;
  values: number[];
  colorsHex: string[];
  anchor: {
    fromCol: number;
    fromRow: number;
    toCol: number;
    toRow: number;
  };
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function quoteSheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function buildStrCache(items: string[]): string {
  const pts = items
    .map(
      (item, i) =>
        `<c:pt idx="${i}"><c:v>${escapeXml(item)}</c:v></c:pt>`
    )
    .join("");
  return `<c:strCache><c:ptCount val="${items.length}"/>${pts}</c:strCache>`;
}

function buildNumCache(values: number[], formatCode = '"Rp "#,##0'): string {
  const pts = values
    .map(
      (v, i) =>
        `<c:pt idx="${i}"><c:v>${Number.isFinite(v) ? v : 0}</c:v></c:pt>`
    )
    .join("");
  return `<c:numCache><c:formatCode>${escapeXml(formatCode)}</c:formatCode><c:ptCount val="${values.length}"/>${pts}</c:numCache>`;
}

function buildColumnChartXml(spec: ColumnChartSpec): string {
  const qSheet = quoteSheetName(spec.sheetName);

  const seriesXml = spec.series
    .map((s, idx) => {
      return `
      <c:ser>
        <c:idx val="${idx}"/>
        <c:order val="${idx}"/>
        <c:tx>
          <c:strRef>
            <c:f>${escapeXml(qSheet)}!${s.nameCell}</c:f>
            <c:strCache>
              <c:ptCount val="1"/>
              <c:pt idx="0"><c:v>${escapeXml(s.name)}</c:v></c:pt>
            </c:strCache>
          </c:strRef>
        </c:tx>
        <c:spPr>
          <a:solidFill><a:srgbClr val="${s.colorHex}"/></a:solidFill>
          <a:ln><a:noFill/></a:ln>
        </c:spPr>
        <c:invertIfNegative val="0"/>
        <c:cat>
          <c:strRef>
            <c:f>${escapeXml(qSheet)}!${spec.categoryRange}</c:f>
            ${buildStrCache(spec.categories)}
          </c:strRef>
        </c:cat>
        <c:val>
          <c:numRef>
            <c:f>${escapeXml(qSheet)}!${s.valueRange}</c:f>
            ${buildNumCache(s.values)}
          </c:numRef>
        </c:val>
      </c:ser>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:date1904 val="0"/>
  <c:lang val="id-ID"/>
  <c:roundedCorners val="1"/>
  <c:chart>
    <c:title>
      <c:tx>
        <c:rich>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:pPr><a:defRPr sz="1200" b="1"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill><a:latin typeface="Calibri"/></a:defRPr></a:pPr>
            <a:r>
              <a:rPr lang="id-ID" sz="1200" b="1"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill></a:rPr>
              <a:t>${escapeXml(spec.title)}</a:t>
            </a:r>
          </a:p>
        </c:rich>
      </c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="col"/>
        <c:grouping val="clustered"/>
        <c:varyColors val="0"/>
        ${seriesXml}
        <c:gapWidth val="120"/>
        <c:overlap val="-15"/>
        <c:axId val="48650112"/>
        <c:axId val="48672768"/>
      </c:barChart>
      <c:catAx>
        <c:axId val="48650112"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="b"/>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill></a:ln></c:spPr>
        <c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"><a:solidFill><a:srgbClr val="475569"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>
        <c:crossAx val="48672768"/>
        <c:crosses val="autoZero"/>
        <c:auto val="1"/>
        <c:lblAlgn val="ctr"/>
        <c:lblOffset val="100"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="48672768"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="l"/>
        <c:majorGridlines>
          <c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill><a:prstDash val="dash"/></a:ln></c:spPr>
        </c:majorGridlines>
        <c:numFmt formatCode="&quot;Rp &quot;#,##0" sourceLinked="0"/>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:spPr><a:ln><a:noFill/></a:ln></c:spPr>
        <c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"><a:solidFill><a:srgbClr val="64748B"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>
        <c:crossAx val="48650112"/>
        <c:crosses val="autoZero"/>
        <c:crossBetween val="between"/>
      </c:valAx>
    </c:plotArea>
    <c:legend>
      <c:legendPos val="b"/>
      <c:overlay val="0"/>
      <c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"><a:solidFill><a:srgbClr val="334155"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>
    </c:legend>
    <c:plotVisOnly val="1"/>
    <c:dispBlanksAs val="gap"/>
  </c:chart>
  <c:spPr>
    <a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>
    <a:ln w="12700"><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill></a:ln>
  </c:spPr>
</c:chartSpace>`;
}

function buildDoughnutChartXml(spec: DoughnutChartSpec): string {
  const qSheet = quoteSheetName(spec.sheetName);

  const dPts = spec.categories
    .map((_, idx) => {
      const hex = spec.colorsHex[idx % spec.colorsHex.length];
      return `
        <c:dPt>
          <c:idx val="${idx}"/>
          <c:bubble3D val="0"/>
          <c:spPr>
            <a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>
            <a:ln w="19050"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln>
          </c:spPr>
        </c:dPt>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:date1904 val="0"/>
  <c:lang val="id-ID"/>
  <c:roundedCorners val="1"/>
  <c:chart>
    <c:title>
      <c:tx>
        <c:rich>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:pPr><a:defRPr sz="1200" b="1"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill><a:latin typeface="Calibri"/></a:defRPr></a:pPr>
            <a:r>
              <a:rPr lang="id-ID" sz="1200" b="1"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill></a:rPr>
              <a:t>${escapeXml(spec.title)}</a:t>
            </a:r>
          </a:p>
        </c:rich>
      </c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:doughnutChart>
        <c:varyColors val="1"/>
        <c:ser>
          <c:idx val="0"/>
          <c:order val="0"/>
          ${dPts}
          <c:dLbls>
            <c:numFmt formatCode="0%" sourceLinked="0"/>
            <c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="850" b="1"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>
            <c:showLegendKey val="0"/>
            <c:showVal val="0"/>
            <c:showCatName val="0"/>
            <c:showSerName val="0"/>
            <c:showPercent val="1"/>
            <c:showBubbleSize val="0"/>
          </c:dLbls>
          <c:cat>
            <c:strRef>
              <c:f>${escapeXml(qSheet)}!${spec.categoryRange}</c:f>
              ${buildStrCache(spec.categories)}
            </c:strRef>
          </c:cat>
          <c:val>
            <c:numRef>
              <c:f>${escapeXml(qSheet)}!${spec.valueRange}</c:f>
              ${buildNumCache(spec.values)}
            </c:numRef>
          </c:val>
        </c:ser>
        <c:firstSliceAng val="0"/>
        <c:holeSize val="55"/>
      </c:doughnutChart>
    </c:plotArea>
    <c:legend>
      <c:legendPos val="r"/>
      <c:overlay val="0"/>
      <c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"><a:solidFill><a:srgbClr val="334155"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>
    </c:legend>
    <c:plotVisOnly val="1"/>
  </c:chart>
  <c:spPr>
    <a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>
    <a:ln w="12700"><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill></a:ln>
  </c:spPr>
</c:chartSpace>`;
}

function buildDrawingXml(
  charts: { rId: string; name: string; anchor: ColumnChartSpec["anchor"] }[]
): string {
  const anchors = charts
    .map(
      (ch, idx) => `
  <xdr:twoCellAnchor>
    <xdr:from>
      <xdr:col>${ch.anchor.fromCol}</xdr:col>
      <xdr:colOff>0</xdr:colOff>
      <xdr:row>${ch.anchor.fromRow}</xdr:row>
      <xdr:rowOff>0</xdr:rowOff>
    </xdr:from>
    <xdr:to>
      <xdr:col>${ch.anchor.toCol}</xdr:col>
      <xdr:colOff>0</xdr:colOff>
      <xdr:row>${ch.anchor.toRow}</xdr:row>
      <xdr:rowOff>0</xdr:rowOff>
    </xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="${idx + 2}" name="${escapeXml(ch.name)}"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm>
        <a:off x="0" y="0"/>
        <a:ext cx="0" cy="0"/>
      </xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${ch.rId}"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>`
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  ${anchors}
</xdr:wsDr>`;
}

/**
 * Injects native OOXML Excel charts into sheet1 of an ExcelJS-generated `.xlsx` buffer.
 * Returns a valid `.xlsx` Buffer readable by Excel, Google Sheets, and LibreOffice Calc.
 */
export async function injectNativeChartsIntoXlsx(
  xlsxBuffer: Buffer,
  options: {
    columnChart?: ColumnChartSpec;
    doughnutChart?: DoughnutChartSpec;
  }
): Promise<Buffer> {
  if (!options.columnChart && !options.doughnutChart) {
    return xlsxBuffer;
  }

  const zip = await JSZip.loadAsync(xlsxBuffer);
  const sheetXmlPath = "xl/worksheets/sheet1.xml";
  const sheetXml = await zip.file(sheetXmlPath)?.async("string");
  if (!sheetXml) return xlsxBuffer;

  const chartFiles: {
    fileName: string;
    partName: string;
    rId: string;
    name: string;
    xml: string;
    anchor: ColumnChartSpec["anchor"];
  }[] = [];

  if (options.columnChart && options.columnChart.categories.length > 0) {
    chartFiles.push({
      fileName: "chart1.xml",
      partName: "/xl/charts/chart1.xml",
      rId: "rId1",
      name: "Grafik Tren Bulanan",
      xml: buildColumnChartXml(options.columnChart),
      anchor: options.columnChart.anchor,
    });
  }

  if (options.doughnutChart && options.doughnutChart.categories.length > 0) {
    const idx = chartFiles.length + 1;
    chartFiles.push({
      fileName: `chart${idx}.xml`,
      partName: `/xl/charts/chart${idx}.xml`,
      rId: `rId${idx}`,
      name: "Grafik Pengeluaran Kategori",
      xml: buildDoughnutChartXml(options.doughnutChart),
      anchor: options.doughnutChart.anchor,
    });
  }

  if (chartFiles.length === 0) {
    return xlsxBuffer;
  }

  // 1. Add chart XML files
  for (const cf of chartFiles) {
    zip.file(`xl/charts/${cf.fileName}`, cf.xml);
  }

  // 2. Add drawing1.xml + drawing1.xml.rels
  zip.file(
    "xl/drawings/drawing1.xml",
    buildDrawingXml(
      chartFiles.map((cf) => ({
        rId: cf.rId,
        name: cf.name,
        anchor: cf.anchor,
      }))
    )
  );

  const drawingRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${chartFiles
  .map(
    (cf) =>
      `  <Relationship Id="${cf.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/${cf.fileName}"/>`
  )
  .join("\n")}
</Relationships>`;
  zip.file("xl/drawings/_rels/drawing1.xml.rels", drawingRelsXml);

  // 3. Link drawing1.xml in xl/worksheets/_rels/sheet1.xml.rels with non-colliding rId
  const sheetRelsPath = "xl/worksheets/_rels/sheet1.xml.rels";
  const existingSheetRels = await zip.file(sheetRelsPath)?.async("string");
  let drawingRelId = "rId1";

  if (existingSheetRels) {
    const matches = Array.from(existingSheetRels.matchAll(/Id="rId(\d+)"/g));
    const maxId = matches.reduce((max, m) => Math.max(max, Number(m[1])), 0);
    drawingRelId = `rId${maxId + 1}`;
    const updatedRels = existingSheetRels.replace(
      "</Relationships>",
      `  <Relationship Id="${drawingRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>\n</Relationships>`
    );
    zip.file(sheetRelsPath, updatedRels);
  } else {
    const freshRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="${drawingRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;
    zip.file(sheetRelsPath, freshRels);
  }

  // 4. Insert <drawing r:id="..."/> in sheet1.xml at valid OOXML position (before <extLst> or </worksheet>)
  let updatedSheetXml = sheetXml;
  if (!updatedSheetXml.includes('xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"')) {
    updatedSheetXml = updatedSheetXml.replace(
      "<worksheet ",
      '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
    );
  }
  const drawingTag = `<drawing r:id="${drawingRelId}"/>`;
  if (updatedSheetXml.includes("<extLst")) {
    updatedSheetXml = updatedSheetXml.replace("<extLst", `${drawingTag}<extLst`);
  } else {
    updatedSheetXml = updatedSheetXml.replace("</worksheet>", `${drawingTag}</worksheet>`);
  }
  zip.file(sheetXmlPath, updatedSheetXml);

  // 5. Register overrides in [Content_Types].xml
  const contentTypesPath = "[Content_Types].xml";
  const ctXml = await zip.file(contentTypesPath)?.async("string");
  if (ctXml) {
    const overrides: string[] = [];
    if (!ctXml.includes("/xl/drawings/drawing1.xml")) {
      overrides.push(
        `<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`
      );
    }
    for (const cf of chartFiles) {
      if (!ctXml.includes(cf.partName)) {
        overrides.push(
          `<Override PartName="${cf.partName}" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`
        );
      }
    }
    if (overrides.length > 0) {
      const updatedCt = ctXml.replace("</Types>", `${overrides.join("")}</Types>`);
      zip.file(contentTypesPath, updatedCt);
    }
  }

  const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return Buffer.from(out);
}
