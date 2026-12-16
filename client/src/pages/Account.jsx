import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import {
  addSavedAddress,
  deleteSavedAddress,
  fetchAccountOverview,
  setDefaultSavedAddress,
  updateAccountProfile,
} from '../services/api.js';
import GstBillModal from '../components/GstBillModal.jsx';

const STATUS_BADGE_STYLES = {
  approved: 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]',
  delivered: 'bg-[#E3EDE6] text-[#1B4332] ring-1 ring-[#C8DDD0]',
  packed: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  dispatched: 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200',
  pending: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  awaiting_rx_review: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  clarification_needed: 'bg-[#FCF3E3] text-[#9A5B13] ring-1 ring-[#ECC98F]',
  rejected: 'bg-[#FDECEC] text-[#9E2A2B] ring-1 ring-[#F5C6C6]',
  cancelled: 'bg-[#F3F5F2] text-[#5D6B63] ring-1 ring-[#DDE4DF]',
};

function StatusBadge({ status }) {
  const style =
    STATUS_BADGE_STYLES[status] || 'bg-[#F3F5F2] text-[#5D6B63] ring-1 ring-[#DDE4DF]';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${style}`}
    >
      {String(status || 'unknown').replace(/_/g, ' ')}
    </span>
  );
}

const VALID_TABS = new Set(['profile', 'addresses', 'prescriptions', 'orders']);

export default function Account() {
  const { user, updateUser } = useAuth();
  const { setSavedAddresses: syncStoreAddresses, setSelectedAddress } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = VALID_TABS.has(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'profile';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(initialTab);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: '',
    full_name: '',
    phone: '',
    age: '',
    relation: 'Self',
    address: '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');

  const [addresses, setAddresses] = useState([]);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressForm, setAddressForm] = useState({
    label: 'Home',
    recipient_name: '',
    phone: '',
    address_line: '',
    city: '',
    pincode: '',
    is_default: false,
  });
  const [addressSaving, setAddressSaving] = useState(false);

  const [prescriptions, setPrescriptions] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedBillOrder, setSelectedBillOrder] = useState(null);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && VALID_TABS.has(paramTab)) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAccountOverview()
      .then((data) => {
        if (!active) return;
        const p = data.profile || {};
        const u = data.user || {};
        setProfileForm({
          name: u.name || '',
          full_name: p.full_name || u.name || '',
          phone: u.phone || '',
          age: p.age ?? '',
          relation: p.relation || 'Self',
          address: p.address || '',
        });
        setAddressForm((prev) => ({
          ...prev,
          recipient_name: u.name || '',
          phone: u.phone || '',
        }));
        setAddresses(data.addresses || []);
        setPrescriptions(data.prescriptions || []);
        setOrders(data.orders || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function switchTab(nextTab) {
    setActiveTab(nextTab);
    setSearchParams({ tab: nextTab });
  }

  function updateAddressState(nextList) {
    setAddresses(nextList);
    syncStoreAddresses(nextList);
    const def = nextList.find((a) => a.is_default === 1) || nextList[0] || null;
    setSelectedAddress(def);
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError('');
    setProfileMessage('');
    setProfileSaving(true);

    try {
      const data = await updateAccountProfile(profileForm);
      updateUser(data.user);
      setProfileForm({
        name: data.user.name || '',
        full_name: data.profile.full_name || '',
        phone: data.user.phone || '',
        age: data.profile.age ?? '',
        relation: data.profile.relation || 'Self',
        address: data.profile.address || '',
      });
      setIsEditingProfile(false);
      setProfileMessage('Health profile updated successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleAddAddress(e) {
    e.preventDefault();
    setError('');
    setAddressSaving(true);

    try {
      const data = await addSavedAddress(addressForm);
      updateAddressState(data.addresses || []);
      setShowAddressForm(false);
      setAddressForm({
        label: 'Home',
        recipient_name: user?.name || '',
        phone: user?.phone || '',
        address_line: '',
        city: '',
        pincode: '',
        is_default: false,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setAddressSaving(false);
    }
  }

  async function handleSetDefaultAddress(addressId) {
    setError('');
    try {
      const data = await setDefaultSavedAddress(addressId);
      updateAddressState(data.addresses || []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteAddress(addressId) {
    setError('');
    try {
      const data = await deleteSavedAddress(addressId);
      updateAddressState(data.addresses || []);
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="rounded-3xl border border-[#DDE5DF] bg-white p-10 text-center text-sm text-[#5D6B63] shadow-xs">
        Loading your health account...
      </div>
    );
  }

  const tabs = [
    { id: 'profile', label: 'Patient Profile', count: null },
    { id: 'addresses', label: 'Saved Addresses', count: addresses.length },
    { id: 'prescriptions', label: 'Past Prescriptions', count: prescriptions.length },
    { id: 'orders', label: 'Order History', count: orders.length },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-[#16432C] via-[#1B4B33] to-[#215C3E] p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-xl font-extrabold text-white ring-1 ring-white/25">
              {(user?.name || 'P').charAt(0).toUpperCase()}
            </div>
            <div>
              <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold text-white/95 ring-1 ring-white/20">
                My Health Account • MedCare Pharmacy
              </span>
              <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight">{user?.name}</h1>
              <p className="text-xs text-white/80">
                {user?.phone || 'No phone'} • {user?.email}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border border-white/15 bg-black/15 px-4 py-2.5 backdrop-blur-xs">
              <div className="text-lg font-extrabold text-white">{addresses.length}</div>
              <div className="text-[11px] text-white/80">Addresses</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-black/15 px-4 py-2.5 backdrop-blur-xs">
              <div className="text-lg font-extrabold text-white">{prescriptions.length}</div>
              <div className="text-[11px] text-white/80">Prescriptions</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-black/15 px-4 py-2.5 backdrop-blur-xs">
              <div className="text-lg font-extrabold text-white">{orders.length}</div>
              <div className="text-[11px] text-white/80">Orders</div>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F5C6C6] bg-[#FDECEC] px-4 py-3 text-sm font-medium text-[#9E2A2B]"
        >
          {error}
        </div>
      )}

      {profileMessage && (
        <div className="rounded-2xl border border-[#C8DDD0] bg-[#E3EDE6] px-4 py-3 text-sm font-semibold text-[#1B4332]">
          {profileMessage}
        </div>
      )}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 rounded-3xl border border-[#DDE5DF] bg-white p-3.5 shadow-xs lg:sticky lg:top-24 lg:w-64">
          <nav className="space-y-1" aria-label="Account sections">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#1B4332] text-white shadow-xs'
                      : 'text-[#4B5B53] hover:bg-[#F3F5F2] hover:text-[#141A17]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        active ? 'bg-white text-[#1B4332]' : 'bg-[#EEF3EE] text-[#1B4332]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 rounded-2xl border border-[#C8DDD0] bg-[#E5ECE6] p-3.5 text-xs text-[#4B5B53]">
            <p className="font-bold text-[#141A17]">Need a refill?</p>
            <p className="mt-1">Upload a new Rx or track deliveries anytime.</p>
            <Link
              to="/upload-prescription"
              className="mt-2.5 inline-block rounded-full bg-[#1B4332] px-4 py-1.5 text-[11px] font-bold text-white hover:bg-[#234E3A]"
            >
              + Upload Rx
            </Link>
          </div>
        </aside>

        <div className="flex-1">
          {activeTab === 'profile' && (
            <section className="rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEFEA] pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#141A17]">Patient Health Profile</h2>
                  <p className="text-xs text-[#5D6B63]">
                    Keep your clinical contact and primary patient information up to date.
                  </p>
                </div>
                {!isEditingProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingProfile(true);
                      setProfileMessage('');
                    }}
                    className="rounded-full border border-[#DDE4DF] bg-[#F7F8F5] px-4 py-2 text-xs font-bold text-[#1B4332] hover:bg-[#E5ECE6]"
                  >
                    Edit Profile
                  </button>
                )}
              </div>

              {!isEditingProfile ? (
                <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                      Account Name
                    </dt>
                    <dd className="mt-1 text-sm font-bold text-[#141A17]">
                      {profileForm.name || '—'}
                    </dd>
                  </div>
                  <div className="rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                      Patient Full Name
                    </dt>
                    <dd className="mt-1 text-sm font-bold text-[#141A17]">
                      {profileForm.full_name || '—'}
                    </dd>
                  </div>
                  <div className="rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                      Mobile Number
                    </dt>
                    <dd className="mt-1 text-sm font-bold text-[#141A17]">
                      {profileForm.phone || '—'}
                    </dd>
                  </div>
                  <div className="rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                      Age &amp; Relation
                    </dt>
                    <dd className="mt-1 text-sm font-bold text-[#141A17]">
                      {profileForm.age ? `${profileForm.age} yrs` : 'Age not set'} •{' '}
                      {profileForm.relation || 'Self'}
                    </dd>
                  </div>
                  <div className="rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4 sm:col-span-2">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-[#5D6B63]">
                      Primary Residential Address
                    </dt>
                    <dd className="mt-1 text-sm text-[#141A17]">
                      {profileForm.address || 'No primary address added yet.'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <form onSubmit={handleSaveProfile} className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="prof-name" className="block text-xs font-bold text-[#141A17]">
                      Account Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-full-name"
                      className="block text-xs font-bold text-[#141A17]"
                    >
                      Patient Full Name (on Rx &amp; Bills)
                    </label>
                    <input
                      id="prof-full-name"
                      type="text"
                      required
                      value={profileForm.full_name}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, full_name: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="prof-phone" className="block text-xs font-bold text-[#141A17]">
                      Mobile Number
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="prof-age" className="block text-xs font-bold text-[#141A17]">
                        Age
                      </label>
                      <input
                        id="prof-age"
                        type="number"
                        min="0"
                        max="130"
                        value={profileForm.age}
                        onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })}
                        className="mt-1.5 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="prof-relation"
                        className="block text-xs font-bold text-[#141A17]"
                      >
                        Relation
                      </label>
                      <select
                        id="prof-relation"
                        value={profileForm.relation}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, relation: e.target.value })
                        }
                        className="mt-1.5 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                      >
                        <option value="Self">Self</option>
                        <option value="Spouse">Spouse</option>
                        <option value="Parent">Parent</option>
                        <option value="Child">Child</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="prof-address" className="block text-xs font-bold text-[#141A17]">
                      Primary Residential Address
                    </label>
                    <textarea
                      id="prof-address"
                      rows={2}
                      value={profileForm.address}
                      onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-[#DDE4DF] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#141A17] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-3 sm:col-span-2">
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="rounded-full bg-[#1B4332] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#234E3A] disabled:opacity-60"
                    >
                      {profileSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="rounded-full border border-[#DDE4DF] bg-white px-5 py-2.5 text-xs font-semibold text-[#4B5B53] hover:bg-[#F7F8F5]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {activeTab === 'addresses' && (
            <section className="space-y-4 rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEFEA] pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#141A17]">
                    Saved Delivery Addresses
                  </h2>
                  <p className="text-xs text-[#5D6B63]">
                    Manage home, office, or family delivery locations for faster checkout.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddressForm((v) => !v)}
                  className="rounded-full bg-[#1B4332] px-4 py-2 text-xs font-bold text-white hover:bg-[#234E3A]"
                >
                  {showAddressForm ? 'Close Form' : '+ Add Address'}
                </button>
              </div>

              {showAddressForm && (
                <form
                  onSubmit={handleAddAddress}
                  className="grid gap-4 rounded-2xl border border-[#C8DDD0] bg-[#E5ECE6]/60 p-5 sm:grid-cols-2"
                >
                  <div>
                    <label htmlFor="addr-label" className="block text-xs font-bold text-[#141A17]">
                      Address Label
                    </label>
                    <select
                      id="addr-label"
                      value={addressForm.label}
                      onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-white px-3 py-2 text-sm text-[#141A17] focus:border-[#1B4332] focus:outline-none"
                    >
                      <option value="Home">Home</option>
                      <option value="Office">Office</option>
                      <option value="Parents">Parents</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="addr-recipient"
                      className="block text-xs font-bold text-[#141A17]"
                    >
                      Recipient Name
                    </label>
                    <input
                      id="addr-recipient"
                      type="text"
                      required
                      value={addressForm.recipient_name}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, recipient_name: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-white px-3 py-2 text-sm text-[#141A17] focus:border-[#1B4332] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="addr-phone" className="block text-xs font-bold text-[#141A17]">
                      Delivery Contact Phone
                    </label>
                    <input
                      id="addr-phone"
                      type="tel"
                      required
                      value={addressForm.phone}
                      onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-white px-3 py-2 text-sm text-[#141A17] focus:border-[#1B4332] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-pincode"
                      className="block text-xs font-bold text-[#141A17]"
                    >
                      Pincode
                    </label>
                    <input
                      id="addr-pincode"
                      type="text"
                      required
                      value={addressForm.pincode}
                      onChange={(e) => setAddressForm({ ...addressForm, pincode: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-white px-3 py-2 text-sm text-[#141A17] focus:border-[#1B4332] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="addr-line" className="block text-xs font-bold text-[#141A17]">
                      House / Flat / Street / Landmark
                    </label>
                    <input
                      id="addr-line"
                      type="text"
                      required
                      value={addressForm.address_line}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, address_line: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-white px-3 py-2 text-sm text-[#141A17] focus:border-[#1B4332] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="addr-city" className="block text-xs font-bold text-[#141A17]">
                      City
                    </label>
                    <input
                      id="addr-city"
                      type="text"
                      required
                      value={addressForm.city}
                      onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DDE4DF] bg-white px-3 py-2 text-sm text-[#141A17] focus:border-[#1B4332] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#141A17]">
                      <input
                        type="checkbox"
                        checked={addressForm.is_default}
                        onChange={(e) =>
                          setAddressForm({ ...addressForm, is_default: e.target.checked })
                        }
                        className="h-4 w-4 rounded accent-[#1B4332]"
                      />
                      Set as default delivery address
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={addressSaving}
                      className="rounded-full bg-[#1B4332] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#234E3A] disabled:opacity-60"
                    >
                      {addressSaving ? 'Saving Address...' : 'Save Delivery Address'}
                    </button>
                  </div>
                </form>
              )}

              {addresses.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#C8DDD0] p-6 text-center text-sm text-[#5D6B63]">
                  No saved delivery addresses yet. Add your first address above.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        addr.is_default
                          ? 'border-[#C8DDD0] bg-[#E5ECE6]/65'
                          : 'border-[#E4E9E5] bg-[#F7F8F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#141A17] ring-1 ring-[#DDE4DF]">
                            {addr.label}
                          </span>
                          {addr.is_default === 1 && (
                            <span className="rounded-full bg-[#1B4332] px-2.5 py-0.5 text-[10px] font-bold text-white">
                              Default
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 text-xs">
                          {addr.is_default !== 1 && (
                            <button
                              type="button"
                              onClick={() => handleSetDefaultAddress(addr.id)}
                              className="font-bold text-[#1B4332] hover:underline"
                            >
                              Make Default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(addr.id)}
                            className="font-semibold text-[#9E2A2B] hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                      <p className="mt-2.5 text-sm font-bold text-[#141A17]">
                        {addr.recipient_name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#4B5B53]">{addr.address_line}</p>
                      <p className="text-xs text-[#4B5B53]">
                        {addr.city} - {addr.pincode}
                      </p>
                      <p className="mt-1 text-[11px] text-[#6B7A72]">Phone: {addr.phone}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === 'prescriptions' && (
            <section className="space-y-4 rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEFEA] pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#141A17]">Past Prescriptions</h2>
                  <p className="text-xs text-[#5D6B63]">
                    Prescriptions uploaded for pharmacist verification and quick refills.
                  </p>
                </div>
                <Link
                  to="/upload-prescription"
                  className="rounded-full bg-[#1B4332] px-4 py-2 text-xs font-bold text-white hover:bg-[#234E3A]"
                >
                  + Upload Prescription
                </Link>
              </div>

              {prescriptions.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#C8DDD0] p-6 text-center text-sm text-[#5D6B63]">
                  No prescriptions uploaded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {prescriptions.map((rx) => (
                    <div
                      key={rx.id}
                      className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4"
                    >
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-[#141A17]">
                            #RX-{String(rx.id).padStart(4, '0')}
                          </span>
                          <StatusBadge status={rx.status} />
                        </div>
                        <p className="mt-1.5 text-sm text-[#141A17]">
                          {rx.notes || 'Uploaded prescription document'}
                        </p>
                        <p className="mt-1 text-xs text-[#6B7A72]">
                          File: <span className="font-mono">{rx.file_url}</span> • Uploaded{' '}
                          {new Date(rx.created_at).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === 'orders' && (
            <section className="space-y-4 rounded-3xl border border-[#DDE5DF] bg-white p-6 text-[#141A17] shadow-xs sm:p-8">
              <div className="border-b border-[#EAEFEA] pb-4">
                <h2 className="text-lg font-extrabold text-[#141A17]">Order History</h2>
                <p className="text-xs text-[#5D6B63]">
                  Track MedCare Pharmacy deliveries and open printable GST tax invoices.
                </p>
              </div>

              {orders.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#C8DDD0] p-6 text-center text-sm text-[#5D6B63]">
                  You have not placed any orders yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-[#E4E9E5] bg-[#F7F8F5] p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E9E5] pb-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-[#141A17]">
                            Order #{order.id}
                          </span>
                          <StatusBadge status={order.status} />
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#4B5B53] ring-1 ring-[#DDE4DF]">
                            {order.delivery_type}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mr-1 text-sm font-extrabold text-[#141A17]">
                            ₹{Number(order.total_amount).toFixed(2)}
                          </span>
                          <Link
                            to={`/orders/${order.id}`}
                            className="rounded-full border border-[#DDE4DF] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141A17] hover:bg-[#E5ECE6]"
                          >
                            Track Order
                          </Link>
                          <button
                            type="button"
                            onClick={() => setSelectedBillOrder(order)}
                            className="rounded-full bg-[#1B4332] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#234E3A]"
                          >
                            GST Bill
                          </button>
                        </div>
                      </div>

                      <ul className="mt-3 space-y-1.5 text-sm">
                        {(order.items || []).map((item, idx) => (
                          <li
                            key={`${order.id}-${item.medicine_id}-${idx}`}
                            className="flex items-center justify-between text-[#4B5B53]"
                          >
                            <span>
                              <span className="font-semibold text-[#141A17]">{item.name}</span>{' '}
                              <span className="text-xs text-[#6B7A72]">× {item.qty}</span>
                              {item.rx_required && (
                                <span className="ml-2 rounded-full bg-[#FCF3E3] px-2 py-0.5 text-[10px] font-bold text-[#9A5B13] ring-1 ring-[#ECC98F]">
                                  Rx
                                </span>
                              )}
                            </span>
                            <span className="text-xs font-semibold text-[#141A17]">
                              ₹{(Number(item.unit_price || 0) * Number(item.qty || 1)).toFixed(2)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E9E5] pt-2.5 text-xs text-[#6B7A72]">
                        <span>{order.address}</span>
                        <span>Placed {new Date(order.created_at).toLocaleDateString('en-IN')}</span>
                      </div>
                      {order.status === 'clarification_needed' && order.clarification_note && (
                        <div className="mt-3 rounded-xl border border-[#ECC98F] bg-[#FCF3E3] px-3.5 py-2.5 text-xs text-[#9A5B13]">
                          <strong>Pharmacist Clarification:</strong> {order.clarification_note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {selectedBillOrder && (
        <GstBillModal
          order={selectedBillOrder}
          user={user}
          onClose={() => setSelectedBillOrder(null)}
        />
      )}
    </div>
  );
}
