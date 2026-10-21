import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer'
import { blChargesTotal, type ContainerBlData } from '@/lib/containerBl'

// House BL de FCL para Contenedores de Clientes. Mismo esquema de casillas que
// el BL de forwarder que usa la operación (Frontline), con la marca de TP.

// Mismo rojo que el House BL de LCL de TP (HouseBLPDF).
const RED = '#C41E3A'
const LINE = '#C41E3A'
const MUTED = '#6B7280'

const s = StyleSheet.create({
  page: { paddingBottom: 18, fontFamily: 'Helvetica', fontSize: 8, color: '#111827' },
  topBar: { height: 9, backgroundColor: RED },
  header: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 18, paddingTop: 6, height: 74 },
  brand: { alignItems: 'center', width: 250 },
  logo: { width: 150, height: 58, objectFit: 'contain' },
  title: { fontSize: 12, color: RED, fontFamily: 'Helvetica-Bold', letterSpacing: 1 },

  body: { marginHorizontal: 18, borderTopWidth: 1, borderColor: LINE },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderColor: LINE },
  cell: { paddingHorizontal: 5, paddingTop: 3, paddingBottom: 4 },
  vline: { borderLeftWidth: 1, borderColor: LINE },
  label: { fontSize: 6.3, color: '#111827' },
  value: { fontSize: 8.2, marginTop: 2, marginLeft: 14, lineHeight: 1.25 },

  refLabel: { fontSize: 7.5, color: RED },
  draft: { fontSize: 14, textAlign: 'center', marginTop: 4 },
  hbl: { fontSize: 14, textAlign: 'center', marginTop: 2, marginLeft: 50 },
  terms: { fontSize: 6.2, color: RED, lineHeight: 1.3, marginTop: 6 },

  goodsHead: { flexDirection: 'row', borderBottomWidth: 1, borderColor: LINE },
  gh: { fontSize: 6.3, paddingHorizontal: 5, paddingTop: 3, paddingBottom: 2 },
  goods: { height: 250, flexDirection: 'row', borderBottomWidth: 1, borderColor: LINE, position: 'relative' },

  money: { fontSize: 8, textAlign: 'right' },
})

const COL = { marks: 150, pkgs: 100, desc: 0, weight: 88, meas: 70 }

export interface ContainerBLPDFProps {
  data: ContainerBlData
  logoBase64: string | null
  cjkFont?: boolean
}

// Si el texto trae chino se pinta con NotoSansSC (Helvetica no tiene esos glifos).
const CJK = /[　-鿿＀-￯]/

export function ContainerBLPDF({ data, logoBase64, cjkFont }: ContainerBLPDFProps) {
  const f = (t?: string | null) => (cjkFont && t && CJK.test(t) ? { fontFamily: 'NotoSansSC' } : {})
  const V = ({ children, style }: { children?: string | null; style?: any }) => (
    <Text style={[s.value, f(children), style]}>{children || ' '}</Text>
  )
  const total = blChargesTotal(data.charges)
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const fmt3 = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: false })
  const issueDate = (() => {
    const d = new Date(`${data.dateOfIssue}T12:00:00`)
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  })()
  const charges = data.charges.filter(c => c.description || c.amount)
  const chargesColumn = (
    <View style={{ marginTop: 4 }}>
      {charges.map((c, i) => (
        <View key={i} style={{ flexDirection: 'row', marginBottom: 2 }}>
          <Text style={{ flex: 1, fontSize: 7.5, marginLeft: 10 }}>{c.description.toUpperCase()}</Text>
          <Text style={[s.money, { width: 70 }]}>{fmt(c.amount)}</Text>
        </View>
      ))}
      {charges.length > 0 && (
        <View style={{ flexDirection: 'row', marginTop: 14 }}>
          <Text style={{ flex: 1 }} />
          <Text style={[s.money, { width: 70, fontFamily: 'Helvetica-Bold' }]}>{fmt(total)}</Text>
        </View>
      )}
    </View>
  )

  return (
    <Document title={`BL ${data.hblNumber}`} author="TP Logistics">
      <Page size="LETTER" style={s.page}>
        <View style={s.topBar} />
        <View style={s.header}>
          <View style={s.brand}>
            {logoBase64 ? <Image src={logoBase64} style={s.logo} /> : <Text style={{ fontSize: 26, fontFamily: 'Helvetica-Bold', color: RED }}>TP LOGISTICS</Text>}
            <Text style={s.title}>BILL OF LADING</Text>
          </View>
        </View>

        <View style={s.body}>
          {/* Partes (izq.) · referencia y transportista (der.) */}
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <View style={[s.row, s.cell, { height: 88 }]}>
                <View><Text style={s.label}>Shipper</Text><V>{data.shipper}</V></View>
              </View>
              <View style={[s.row, s.cell, { height: 72 }]}>
                <View><Text style={s.label}>Consignee (if &quot;to Order&quot; so indicate)</Text><V>{data.consignee}</V></View>
              </View>
              <View style={[s.row, s.cell, { height: 50 }]}>
                <View><Text style={s.label}>Notify Party (No Claim shall attach for failure to notify)</Text><V>{data.notifyParty}</V></View>
              </View>
              <View style={[s.row, { height: 29 }]}>
                <View style={[s.cell, { width: '50%' }]}><Text style={s.label}>Pre-carriage by</Text><V>{data.preCarriageBy || 'X X X X X X X X X X X X'}</V></View>
                <View style={[s.cell, s.vline, { width: '50%' }]}><Text style={s.label}>Place of Receipt</Text><V>{data.placeOfReceipt || 'X X X X X X X X X X X X'}</V></View>
              </View>
              <View style={{ flexDirection: 'row', height: 29 }}>
                <View style={[s.cell, { width: '50%' }]}><Text style={s.label}>Ocean Vessel &amp; Voyage No.</Text><V>{data.vesselVoyage}</V></View>
                <View style={[s.cell, s.vline, { width: '50%' }]}><Text style={s.label}>Port of Loading</Text><V>{data.portOfLoading}</V></View>
              </View>
            </View>

            <View style={[s.vline, { width: 245 }]}>
              <View style={[s.cell, { height: 62 }]}>
                <Text style={s.refLabel}>Ref.</Text>
                <Text style={s.draft}>{data.draft ? 'DRAFT' : 'ORIGINAL'}</Text>
                <Text style={s.hbl}>(H) {data.hblNumber}</Text>
              </View>
              <View style={[s.cell, { height: 76 }]}>
                <Text style={{ fontSize: 8 }}>Name of Carrier</Text>
                <V style={{ marginLeft: 4, marginTop: 4 }}>{data.carrierInfo}</V>
              </View>
              <View style={[s.cell, { paddingBottom: 6, borderBottomWidth: 1, borderColor: LINE }]}>
                <Text style={s.terms}>
                  RECEIVED by the Carrier the Goods as specified below in apparent good order and condition unless otherwise stated, to be transported to such place as agreed, authorised or permitted herein and subject to all the terms and conditions appearing on the front and reverse of this Bill of Lading to which the Merchant agrees by accepting this Bill of Lading, any local privileges and Customs notwithstanding.
                </Text>
                <Text style={s.terms}>
                  The particulars given below as stated by the Shipper and the weight, measure, quantity, condition, contents and value of Goods are unknown to the Carrier.
                </Text>
              </View>
              <View style={[s.cell, { flex: 1 }]}>
                <Text style={s.label}>For Delivery of Goods, Please Apply to</Text>
                <V style={{ marginLeft: 4, fontSize: 7.5 }}>{data.deliveryAgent}</V>
              </View>
            </View>
          </View>

          {/* Destinos */}
          <View style={[s.row, { height: 29 }]}>
            <View style={[s.cell, { width: 170 }]}><Text style={s.label}>Port of Discharge</Text><V>{data.portOfDischarge}</V></View>
            <View style={[s.cell, s.vline, { flex: 1 }]}><Text style={s.label}>Place of Delivery</Text><V>{data.placeOfDelivery}</V></View>
            <View style={[s.cell, s.vline, { width: 245 }]}><Text style={s.label}>Final Destination (For Customs Reference Only)</Text><V>{data.finalDestination}</V></View>
          </View>

          {/* Mercancía */}
          <View style={s.goodsHead}>
            <Text style={[s.gh, { width: COL.marks }]}>Container No. &amp; Seal No.{'\n'}Marks and Nos</Text>
            <Text style={[s.gh, s.vline, { width: COL.pkgs }]}>Number of Pkgs.{'\n'}Container or Shipping Units</Text>
            <Text style={[s.gh, s.vline, { flex: 1 }]}>Description of Goods</Text>
            <Text style={[s.gh, s.vline, { width: COL.weight }]}>Gross Weight{'\n'}(Kilos)</Text>
            <Text style={[s.gh, s.vline, { width: COL.meas }]}>Measurement{'\n'}(Cubic Meter)</Text>
          </View>
          <View style={s.goods}>
            {data.draft && (
              <View style={{ position: 'absolute', left: 60, top: 0, width: 80, height: 250, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ width: 240, textAlign: 'center', fontSize: 72, color: '#FBC4C8', fontFamily: 'Helvetica-Bold', transform: 'rotate(-90deg)' }}>
                  DRAFT
                </Text>
              </View>
            )}
            <View style={{ width: COL.marks, padding: 5 }}>
              <Text style={[{ fontSize: 8, lineHeight: 1.3 }, f(data.marks)]}>{data.marks}</Text>
            </View>
            <View style={{ flex: 1, paddingTop: 5, paddingHorizontal: 5 }}>
              <Text style={{ fontSize: 8, marginLeft: COL.pkgs + 60 - 5 }}>Said to Contain</Text>
              <View style={{ flexDirection: 'row' }}>
                <Text style={{ width: COL.pkgs, fontSize: 8 }}>{data.packages}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[{ fontSize: 8, lineHeight: 1.3 }, f(data.description)]}>{data.description.toUpperCase()}</Text>
                  {!!data.hsCodes && <Text style={{ fontSize: 8, lineHeight: 1.3 }}>HS CODE: {data.hsCodes}</Text>}
                </View>
              </View>
              <View style={{ position: 'absolute', bottom: 8, left: COL.pkgs - 30 }}>
                {!!data.clause && <Text style={{ fontSize: 8.5 }}>{data.clause}</Text>}
                {!!data.equipmentSummary && <Text style={{ fontSize: 8.5, marginTop: 2 }}>{data.equipmentSummary}</Text>}
              </View>
            </View>
            <Text style={{ width: COL.weight, padding: 5, fontSize: 8, textAlign: 'right' }}>{data.grossWeight != null ? fmt3(data.grossWeight) : ''}</Text>
            <Text style={{ width: COL.meas, padding: 5, fontSize: 8, textAlign: 'right' }}>{data.measurement != null ? fmt3(data.measurement) : ''}</Text>
          </View>

          {/* Fletes y emisión */}
          <View style={[s.row, { height: 27 }]}>
            <View style={[s.cell, { width: 170 }]}><Text style={s.label}>Currency</Text><V style={{ marginLeft: 60 }}>{data.currency}</V></View>
            <View style={[s.cell, s.vline, { flex: 1 }]}><Text style={s.label}>Freight payable at</Text><V style={{ marginLeft: 60 }}>{`FREIGHT ${data.freightTerms}`}</V></View>
            <View style={[s.cell, s.vline, { width: 245 }]}>
              <Text style={s.label}>Place and Date of Issue</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <V style={{ marginLeft: 50 }}>{data.placeOfIssue}</V>
                <V style={{ marginLeft: 0 }}>{issueDate}</V>
              </View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', height: 92 }}>
            <View style={[s.cell, { width: 170 }]}>
              <Text style={s.label}>Freight &amp; Charges Prepaid</Text>
              {data.freightTerms === 'PREPAID' && chargesColumn}
            </View>
            <View style={[s.cell, s.vline, { flex: 1 }]}>
              <Text style={s.label}>Freight &amp; Charges Collect</Text>
              {data.freightTerms === 'COLLECT' && chargesColumn}
            </View>
            <View style={[s.cell, s.vline, { width: 245, justifyContent: 'flex-end' }]}>
              <Text style={{ fontSize: 7, textAlign: 'right', color: MUTED, marginBottom: 14 }}>Page: 1/1</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {logoBase64 && <Image src={logoBase64} style={{ width: 54, height: 24, objectFit: 'contain' }} />}
                <Text style={{ fontSize: 8 }}>For <Text style={{ fontFamily: 'Helvetica-Bold' }}>TP LOGISTICS</Text> (as carrier)</Text>
              </View>
              <View style={{ borderTopWidth: 0.5, borderColor: MUTED, marginTop: 12, marginLeft: 60 }} />
              <Text style={{ fontSize: 6, color: MUTED, textAlign: 'center', marginLeft: 60, marginTop: 1 }}>Authorized signature</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  )
}
