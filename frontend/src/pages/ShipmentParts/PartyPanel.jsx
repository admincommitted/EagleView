import { Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import { CheckField, Panel } from './layout';
import { MasterLookup, PartyLookup } from './MasterLookup';
import { blankable, textProps, valueProps } from './formBindings';
import { OPTIONS } from './shipmentForm';

const upperState = (state) => String(state).toUpperCase();

// a party box followed by its "same as ..." tick in the next cell (Notify = Importer, Seller = Supplier)
function SameAsField({ label, sameLabel, same, onSameChange, children }) {
  return (
    <>
      <Field label={label}>{children}</Field>
      <CheckField label={sameLabel} checked={same} onCheckedChange={onSameChange} />
    </>
  );
}

export default function PartyPanel({ form }) {
  const { shipment, isImport, labels, setValue, setShipment } = form;
  const setData = (key) => (value) => setValue('data.' + key, value);
  const pickName = (key) => (party) => setValue(key, party.name);

  const changeMainParty = (name) => setShipment((current) => ({
    ...current,
    mainParty: name,
    mainPartyId: null,
    ...(current.data.notifySame && { notifyParty: name }),
    ...(current.billingType === labels.main && { billingParty: name }),
  }));
  const pickMainAddress = (address) => setShipment((current) => ({
    ...current,
    mainAddress: address.address,
    ...(current.data.notifySame && { data: { ...current.data, notifyAddress: address.address } }),
    ...(current.billingParty === current.mainParty && { billingAddress: address.address }),
    ...(!current.placeOfSupply && address.state && { placeOfSupply: upperState(address.state) }),
  }));
  const pickMainParty = (party) => setShipment((current) => ({
    ...current,
    mainParty: party.name,
    mainPartyId: party.id,
    mainAddress: party.address,
    ...(!current.marketingPerson && party.marketingPerson && { marketingPerson: party.marketingPerson }),
    ...(!current.placeOfSupply && party.state && { placeOfSupply: upperState(party.state) }),
    ...(current.data.notifySame && { notifyParty: party.name, data: { ...current.data, notifyAddress: party.address } }),
    ...((current.data.billingSame || !current.billingParty || current.billingType === labels.main)
      && { billingParty: party.name, billingAddress: party.address, billingType: current.billingType || labels.main }),
  }));
  const changeMainAddress = (address) => setShipment((current) => ({
    ...current,
    mainAddress: address,
    ...(current.data.notifySame && { data: { ...current.data, notifyAddress: address } }),
    ...(current.billingType === labels.main && { billingAddress: address }),
  }));

  const changeOtherParty = (name) => setShipment((current) => ({
    ...current,
    otherParty: name,
    ...(current.billingType === labels.other && { billingParty: name }),
    ...(current.data.sellerSame && { data: { ...current.data, seller: name } }),
  }));
  const pickOtherParty = (party) => setShipment((current) => ({
    ...current,
    otherParty: party.name,
    ...(current.billingType === labels.other && { billingParty: party.name, billingAddress: party.address }),
    data: { ...current.data, otherAddress: party.address, ...(current.data.sellerSame && { seller: party.name }) },
  }));

  // party picked together with its address kept under data
  const pickWithAddress = (nameKey, addressKey) => (party) => setShipment((current) => ({
    ...current,
    [nameKey]: party.name,
    data: { ...current.data, [addressKey]: party.address },
  }));

  const setNotifySame = (same) => setShipment((current) => ({
    ...current,
    notifyParty: same ? current.mainParty : current.notifyParty,
    data: { ...current.data, notifySame: same, notifyAddress: same ? current.mainAddress : current.data.notifyAddress },
  }));
  const setSellerSame = (same) => setShipment((current) => ({
    ...current,
    data: { ...current.data, sellerSame: same, seller: same ? current.otherParty : current.data.seller },
  }));

  const billingFrom = {
    [labels.main]: (current) => ({ billingParty: current.mainParty, billingAddress: current.mainAddress }),
    [labels.other]: (current) => ({ billingParty: current.otherParty, billingAddress: current.data.otherAddress }),
    'Overseas Agent': (current) => ({ billingParty: current.overseasAgent, billingAddress: current.data.overseasAddress }),
    SubAgent: (current) => ({ billingParty: current.subAgent, billingAddress: current.data.subAgentAddress }),
  };
  const changeBillingType = (billingType) => setShipment((current) => ({
    ...current,
    billingType,
    ...billingFrom[billingType]?.(current),
  }));
  const pickBilling = (party) => setShipment((current) => ({
    ...current,
    billingParty: party.name,
    billingAddress: party.address,
    ...(party.state && { placeOfSupply: upperState(party.state) }),
  }));
  const pickBillingAddress = (address) => setShipment((current) => ({
    ...current,
    billingAddress: address.address,
    ...(address.state && { placeOfSupply: upperState(address.state) }),
  }));

  return (
    <Panel title="Party Details">
      <FieldGrid>
        <Field label={labels.main} required>
          <PartyLookup type={isImport ? 'consignee' : 'shipper'} value={shipment.mainParty} mandatory onText={changeMainParty} onAddress={pickMainAddress} onPick={pickMainParty} />
        </Field>
        <Field label="Address" span={2}><Input value={shipment.mainAddress} onChange={(event) => changeMainAddress(event.target.value)} /></Field>
        <Field label={labels.other}>
          <PartyLookup type="foreign" value={shipment.otherParty} onText={changeOtherParty} onAddress={(address) => setData('otherAddress')(address.address)} onPick={pickOtherParty} />
        </Field>
        <Field label={isImport ? 'Broker' : 'Buyer'}>
          <PartyLookup type={isImport ? '' : 'buyer'} value={shipment.data.broker} onText={setData('broker')} onPick={pickName('data.broker')} />
        </Field>
        <Field label="Sub Agent1">
          <PartyLookup type="subagent" value={shipment.subAgent} onText={(name) => setValue('subAgent', name)} onAddress={(address) => setData('subAgentAddress')(address.address)} onPick={pickWithAddress('subAgent', 'subAgentAddress')} />
        </Field>
        <Field label="Address" span={2}><Input {...textProps(form, 'data.subAgentAddress')} /></Field>
        <Field label="Sub Agent2">
          <PartyLookup type="subagent" value={shipment.data.subAgent2} onText={setData('subAgent2')} onPick={pickName('data.subAgent2')} />
        </Field>
        <Field label="CHA">
          <MasterLookup what="cha" value={shipment.cha} onText={(name) => setValue('cha', name)} onPick={pickName('cha')} placeholder="CHA master" />
        </Field>
        <Field label="OverSeas Agt">
          <PartyLookup type="overseas" value={shipment.overseasAgent} onText={(name) => setValue('overseasAgent', name)} onAddress={(address) => setData('overseasAddress')(address.address)} onPick={pickWithAddress('overseasAgent', 'overseasAddress')} />
        </Field>
        <Field label="Address" span={2}><Input {...textProps(form, 'data.overseasAddress')} /></Field>
        <Field label="OverSeas Agt2">
          <PartyLookup type="overseas" value={shipment.data.overseasAgent2} onText={setData('overseasAgent2')} onPick={pickName('data.overseasAgent2')} />
        </Field>
        <Field label="Routed By">
          <PartyLookup value={shipment.data.routedBy} onText={setData('routedBy')} onPick={pickName('data.routedBy')} />
        </Field>
        <SameAsField label="Notify" sameLabel={'same as ' + labels.main} same={shipment.data.notifySame} onSameChange={setNotifySame}>
          <PartyLookup type="notify" value={shipment.notifyParty} disabled={Boolean(shipment.data.notifySame)} onText={(name) => setValue('notifyParty', name)} onAddress={(address) => setData('notifyAddress')(address.address)} onPick={pickWithAddress('notifyParty', 'notifyAddress')} />
        </SameAsField>
        <Field label="Notify Address" span={2}><Input {...textProps(form, 'data.notifyAddress')} /></Field>
        <SameAsField label={isImport ? 'Seller' : 'Manufacturer'} sameLabel={'same as ' + labels.other} same={shipment.data.sellerSame} onSameChange={setSellerSame}>
          <PartyLookup type={isImport ? 'foreign' : 'shipper'} value={shipment.data.seller} disabled={Boolean(shipment.data.sellerSame)} onText={setData('seller')} onPick={pickName('data.seller')} />
        </SameAsField>
        <Field label="Billing Type">
          <SelectBox {...blankable} value={shipment.billingType} onValueChange={changeBillingType} options={[labels.main, labels.other, 'Overseas Agent', 'SubAgent', 'Other']} />
        </Field>
        <Field label="Billing Cust.">
          <PartyLookup value={shipment.billingParty} onText={(name) => setValue('billingParty', name)} onAddress={pickBillingAddress} onPick={pickBilling} />
        </Field>
        <Field label="Billing Address" span={2}><Input {...textProps(form, 'billingAddress')} /></Field>
        <Field label="Cost Center">
          <MasterLookup what="costcentre" value={shipment.costCentre} onText={(name) => setValue('costCentre', name)} onPick={pickName('costCentre')} noAdd />
        </Field>
        <Field label="Actl Shipper">
          <PartyLookup type={isImport ? 'foreign' : 'shipper'} value={shipment.data.actualShipper} onText={setData('actualShipper')} onPick={pickName('data.actualShipper')} />
        </Field>
        <Field label="Actl Consignee">
          <PartyLookup type={isImport ? 'consignee' : 'foreign'} value={shipment.data.actualConsignee} onText={setData('actualConsignee')} onPick={pickName('data.actualConsignee')} />
        </Field>
        <Field label="OBL Type"><SelectBox {...blankable} {...valueProps(form, 'data.oblType')} options={OPTIONS.oblType} /></Field>
        <Field label="Forwarder">
          <PartyLookup value={shipment.data.forwarder} onText={setData('forwarder')} onPick={pickName('data.forwarder')} />
        </Field>
      </FieldGrid>
    </Panel>
  );
}
