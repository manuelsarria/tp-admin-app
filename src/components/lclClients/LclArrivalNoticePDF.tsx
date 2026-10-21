import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer'
import { noticeDate, noticeNum, type LclNoticeData } from '@/lib/lclNotice'

// Aviso de llegada LCL con la marca de TP: las mismas casillas que el aviso que
// mandan los consolidadores (shipper/consignatario, buque, puertos, ETD/ETA,
// marcas, bultos, peso, volumen), sin datos del agente de origen.

const ACCENT = '#FACC15'
const NAVY = '#0A0A0A'
const LINE = '#CBD5E1'
const MUTED = '#6B7280'

const s = StyleSheet.create({
  page: { paddingBottom: 40, fontFamily: 'Helvetica', fontSize: 8.5, color: '#111827' },
  topBar: { height: 8, backgroundColor: ACCENT },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 28, paddingTop: 12, paddingBottom: 10 },
  logo: { width: 140, height: 46, objectFit: 'contain' },
  brandText: { fontSize: 18, fontFamily: 'Helvetica-Bold', color: NAVY },
  titleBox: { alignItems: 'flex-end' },
  title: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: NAVY, letterSpacing: 0.5 },
  subtitle: { fontSize: 8.5, color: '#CA8A04', marginTop: 2, fontFamily: 'Helvetica-Bold' },
  body: { marginHorizontal: 28 },
  grid: { flexDirection: 'row', borderWidth: 1, borderColor: LINE, marginTop: 8 },
  col: { flex: 1 },
  box: { borderBottomWidth: 1, borderColor: LINE, paddingHorizontal: 6, paddingVertical: 4, minHeight: 30 },
  label: { fontSize: 6.5, color: MUTED, fontFamily: 'Helvetica-Bold', letterSpacing: 0.4 },
  value: { fontSize: 9, marginTop: 2, lineHeight: 1.25 },
  big: { fontSize: 11, fontFamily: 'Helvetica-Bold', marginTop: 2 },
  section: { backgroundColor: NAVY, color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 8, paddingHorizontal: 6, paddingVertical: 3, marginTop: 10, borderLeftWidth: 3, borderColor: ACCENT },
  th: { fontSize: 6.8, fontFamily: 'Helvetica-Bold', color: MUTED, paddingHorizontal: 6, paddingVertical: 4 },
  td: { fontSize: 8.5, paddingHorizontal: 6, paddingVertical: 5, lineHeight: 1.3 },
  message: { borderWidth: 1, borderColor: LINE, padding: 8, marginTop: 4, fontSize: 8.8, lineHeight: 1.4 },
  footer: { position: 'absolute', bottom: 16, left: 28, right: 28, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: MUTED, borderTopWidth: 1, borderColor: LINE, paddingTop: 5 },
})

const CJK = /[　-鿿＀-￯]/

export function LclArrivalNoticePDF({ data, logoBase64, cjkFont }: { data: LclNoticeData; logoBase64: string | null; cjkFont?: boolean }) {
  const f = (t?: string | null) => (cjkFont && t && CJK.test(t) ? { fontFamily: 'NotoSansSC' } : {})
  const Box = ({ label, value, big, last }: { label: string; value?: string | number | null; big?: boolean; last?: boolean }) => (
    <View style={[s.box, last ? { borderBottomWidth: 0 } : {}]}>
      <Text style={s.label}>{label.toUpperCase()}</Text>
      <Text style={[big ? s.big : s.value, f(value == null ? null : String(value))]}>{value == null || value === '' ? ' ' : String(value)}</Text>
    </View>
  )
  const lbs = data.totalWeight != null ? data.totalWeight * 2.20462 : null
  const cft = data.totalCbm != null ? data.totalCbm * 35.3147 : null
  const cols = { marks: 150, pkgs: 60, weight: 90, cbm: 75 }

  return (
    <Document title={`Aviso de llegada ${data.hblNumber}`} author="TP Logistics">
      <Page size="A4" style={s.page}>
        <View style={s.topBar} />
        <View style={s.header}>
          {logoBase64 ? <Image src={logoBase64} style={s.logo} /> : <Text style={s.brandText}>TP LOGISTICS</Text>}
          <View style={s.titleBox}>
            <Text style={s.title}>AVISO DE LLEGADA</Text>
            <Text style={s.subtitle}>ARRIVAL NOTICE · CARGA SUELTA (LCL)</Text>
          </View>
        </View>

        <View style={s.body}>
          <View style={s.grid}>
            <View style={[s.col, { borderRightWidth: 1, borderColor: LINE }]}>
              <Box label="Shipper" value={data.shipperName} />
              <Box label="Consignatario / Consignee" value={data.consigneeName} />
              <Box label="Cliente" value={data.clientName} />
              <Box label="Naviera / Carrier" value={data.shippingLine} />
              <Box label="Buque / Vessel" value={[data.vessel, data.voyage && `Viaje ${data.voyage}`].filter(Boolean).join(' · ')} last />
            </View>
            <View style={s.col}>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1, borderRightWidth: 1, borderColor: LINE }}><Box label="House B/L" value={data.hblNumber} big /></View>
                <View style={{ flex: 1 }}><Box label="Fecha / Date" value={noticeDate(data.date)} /></View>
              </View>
              <Box label="Master B/L" value={data.mblNumber} />
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1, borderRightWidth: 1, borderColor: LINE }}><Box label="Puerto de carga / POL" value={data.portOfLoading} /></View>
                <View style={{ flex: 1 }}><Box label="Zarpe / ETD" value={noticeDate(data.departureDate)} /></View>
              </View>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1, borderRightWidth: 1, borderColor: LINE }}><Box label="Puerto de descarga / POD" value={data.portOfDischarge} /></View>
                <View style={{ flex: 1 }}><Box label="Llegada / ETA" value={noticeDate(data.eta)} big /></View>
              </View>
              <Box label="Lugar de entrega / Place of delivery" value={data.placeOfDelivery} last />
            </View>
          </View>

          <Text style={s.section}>CONTENEDOR</Text>
          <View style={{ flexDirection: 'row', borderWidth: 1, borderTopWidth: 0, borderColor: LINE }}>
            <View style={{ flex: 1, borderRightWidth: 1, borderColor: LINE }}><Box label="Tipo" value={data.containerType} last /></View>
            <View style={{ flex: 1.4, borderRightWidth: 1, borderColor: LINE }}><Box label="Número" value={data.containerNumber} last /></View>
            <View style={{ flex: 1.2 }}><Box label="Sello" value={data.sealNumber} last /></View>
          </View>

          <Text style={s.section}>DETALLE DE LA CARGA</Text>
          <View style={{ borderWidth: 1, borderTopWidth: 0, borderColor: LINE }}>
            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: LINE }}>
              <Text style={[s.th, { width: cols.marks }]}>MARCAS</Text>
              <Text style={[s.th, { width: cols.pkgs, textAlign: 'right' }]}>BULTOS</Text>
              <Text style={[s.th, { flex: 1 }]}>DESCRIPCIÓN DE LA MERCANCÍA</Text>
              <Text style={[s.th, { width: cols.weight, textAlign: 'right' }]}>PESO BRUTO</Text>
              <Text style={[s.th, { width: cols.cbm, textAlign: 'right' }]}>VOLUMEN</Text>
            </View>
            <View style={{ flexDirection: 'row', minHeight: 110 }}>
              <Text style={[s.td, { width: cols.marks }, f(data.marks)]}>{data.marks || ' '}</Text>
              <Text style={[s.td, { width: cols.pkgs, textAlign: 'right' }]}>{data.pieces ?? ' '}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.td, f(data.description)]}>
                  {[data.packageType, data.description].filter(Boolean).join('\n') || ' '}
                </Text>
                {data.hsCode && <Text style={[s.td, { paddingTop: 0 }]}>HS: {data.hsCode}</Text>}
              </View>
              <Text style={[s.td, { width: cols.weight, textAlign: 'right' }]}>{data.totalWeight != null ? `${noticeNum(data.totalWeight)} Kgs` : ' '}</Text>
              <Text style={[s.td, { width: cols.cbm, textAlign: 'right' }]}>{data.totalCbm != null ? `${noticeNum(data.totalCbm, 3)} Cbm` : ' '}</Text>
            </View>
            <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: LINE }}>
              <Text style={[s.td, { width: cols.marks, fontFamily: 'Helvetica-Bold' }]}>TOTALES</Text>
              <Text style={[s.td, { width: cols.pkgs, textAlign: 'right', fontFamily: 'Helvetica-Bold' }]}>{data.pieces ?? ''}</Text>
              <Text style={[s.td, { flex: 1 }]}> </Text>
              <View style={{ width: cols.weight }}>
                <Text style={[s.td, { textAlign: 'right', fontFamily: 'Helvetica-Bold', paddingBottom: 0 }]}>{data.totalWeight != null ? `${noticeNum(data.totalWeight)} Kgs` : ''}</Text>
                <Text style={[s.td, { textAlign: 'right', color: MUTED, paddingTop: 1 }]}>{lbs != null ? `${noticeNum(lbs)} Lbs` : ''}</Text>
              </View>
              <View style={{ width: cols.cbm }}>
                <Text style={[s.td, { textAlign: 'right', fontFamily: 'Helvetica-Bold', paddingBottom: 0 }]}>{data.totalCbm != null ? `${noticeNum(data.totalCbm, 3)} Cbm` : ''}</Text>
                <Text style={[s.td, { textAlign: 'right', color: MUTED, paddingTop: 1 }]}>{cft != null ? `${noticeNum(cft)} Cft` : ''}</Text>
              </View>
            </View>
          </View>

          <Text style={s.section}>COMENTARIOS</Text>
          <Text style={s.message}>{data.message}</Text>
        </View>

        <View style={s.footer} fixed>
          <Text>TP Logistics — Panamá · +507 6208-9311 · import@tplogist.com</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}
