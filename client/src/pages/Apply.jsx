import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { get, uploadWithProgress } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Button, ErrorNotice, Field, InfoNotice, Progress, Skeleton, Tag } from '../components/ui'
import { CATEGORY_LABELS, categoryLabel, formatDateTime } from '../lib/format'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']
const MAX_IMAGE = 5 * 1024 * 1024
const MAX_VIDEO = 50 * 1024 * 1024
const MAX_EXTRA = 10 * 1024 * 1024

const COUNTRIES = [
  'Philippines', 'South Korea', 'Japan', 'China', 'Thailand', 'Vietnam', 'Indonesia', 'Malaysia',
  'Singapore', 'India', 'Australia', 'New Zealand', 'United States', 'Canada', 'Mexico', 'Brazil',
  'United Kingdom', 'Ireland', 'France', 'Germany', 'Spain', 'Italy', 'Netherlands', 'Sweden',
  'Poland', 'Turkey', 'United Arab Emirates', 'Saudi Arabia', 'Egypt', 'South Africa', 'Nigeria',
  'Kenya', 'Other'
]

function bytes(size) {
  if (!size) return ''
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export default function Apply() {
  const { slug } = useParams()
  const { user } = useAuth()
  const [audition, setAudition] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)

  const [form, setForm] = useState({
    full_name: '',
    date_of_birth: '',
    nationality: '',
    gender: '',
    email: '',
    phone: '',
    country: '',
    city: '',
    category: '',
    introduction: '',
    experience: ''
  })
  const [photo, setPhoto] = useState(null)
  const [video, setVideo] = useState(null)
  const [extras, setExtras] = useState([])
  const [fields, setFields] = useState({})
  const [error, setError] = useState('')
  const [duplicate, setDuplicate] = useState(false)
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)

  const photoRef = useRef(null)
  const videoRef = useRef(null)
  const extrasRef = useRef(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    get(`/auditions/${slug}`)
      .then((payload) => {
        if (!alive) return
        setAudition(payload.audition)
        setForm((previous) => ({
          ...previous,
          category: payload.audition?.category || '',
          email: previous.email || user?.email || '',
          full_name: previous.full_name || user?.full_name || ''
        }))
      })
      .catch((problem) => alive && setLoadError(problem.message || 'This audition could not load.'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [slug, user?.email, user?.full_name])

  const categories = useMemo(() => Object.entries(CATEGORY_LABELS), [])

  function update(name, value) {
    setForm((previous) => ({ ...previous, [name]: value }))
    setFields((previous) => ({ ...previous, [name]: undefined }))
  }

  function pickPhoto(file) {
    setFields((previous) => ({ ...previous, profile_photo: undefined }))
    if (!file) {
      setPhoto(null)
      return
    }
    if (!IMAGE_TYPES.includes(file.type)) {
      setFields((previous) => ({ ...previous, profile_photo: 'Use a JPG, PNG or WEBP image.' }))
      return
    }
    if (file.size > MAX_IMAGE) {
      setFields((previous) => ({ ...previous, profile_photo: 'Images must be 5 MB or smaller.' }))
      return
    }
    setPhoto(file)
  }

  function pickVideo(file) {
    setFields((previous) => ({ ...previous, audition_video: undefined }))
    if (!file) {
      setVideo(null)
      return
    }
    if (!VIDEO_TYPES.includes(file.type)) {
      setFields((previous) => ({ ...previous, audition_video: 'Use an MP4, MOV or WEBM video.' }))
      return
    }
    if (file.size > MAX_VIDEO) {
      setFields((previous) => ({ ...previous, audition_video: 'Videos must be 50 MB or smaller.' }))
      return
    }
    setVideo(file)
  }

  function pickExtras(files) {
    const list = Array.from(files || [])
    const oversized = list.find((file) => file.size > MAX_EXTRA)
    if (oversized) {
      setFields((previous) => ({ ...previous, extra_files: `${oversized.name} is larger than 10 MB.` }))
      return
    }
    setFields((previous) => ({ ...previous, extra_files: undefined }))
    setExtras(list.slice(0, 3))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setDuplicate(false)

    const local = {}
    if (!form.full_name.trim()) local.full_name = 'Enter your full name.'
    if (!form.date_of_birth) local.date_of_birth = 'Enter your date of birth.'
    if (!form.nationality.trim()) local.nationality = 'Enter your nationality.'
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      local.email = 'Enter a valid email address.'
    }
    if (!form.phone.trim()) local.phone = 'Enter a contact number.'
    if (!form.country.trim()) local.country = 'Select your country.'
    if (!form.city.trim()) local.city = 'Enter your city.'
    if (!form.category) local.category = 'Choose an audition category.'
    if (!form.introduction.trim()) local.introduction = 'Write a short introduction.'
    if (!photo) local.profile_photo = 'Upload a profile photo.'
    if (!video) local.audition_video = 'Upload an audition video.'

    if (Object.keys(local).length) {
      setFields(local)
      setError('Please complete the highlighted fields.')
      return
    }

    const body = new FormData()
    body.append('audition_id', audition.id)
    Object.entries(form).forEach(([key, value]) => body.append(key, value))
    body.append('profile_photo', photo)
    body.append('audition_video', video)
    extras.forEach((file) => body.append('extra_files', file))

    setBusy(true)
    setProgress(0)
    try {
      const data = await uploadWithProgress('/applications', body, setProgress)
      setDone(data?.application || {})
    } catch (problem) {
      if (problem.status === 409) setDuplicate(true)
      else {
        setError(problem.message || 'Your application could not be submitted.')
        if (problem?.data?.fields) setFields(problem.data.fields)
      }
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <section className="section">
        <div className="container">
          <Skeleton height={320} />
        </div>
      </section>
    )
  }

  if (loadError || !audition) {
    return (
      <section className="section">
        <div className="container container--narrow">
          <ErrorNotice onRetry={() => window.location.reload()}>
            {loadError || 'This audition could not load.'}
          </ErrorNotice>
        </div>
      </section>
    )
  }

  if (done) {
    return (
      <section className="section">
        <div className="container container--narrow center">
          <p className="eyebrow">Application received</p>
          <h1 className="pageheader__title">Thank you — your application is submitted</h1>
          <p className="section-desc">
            {audition.title} · {categoryLabel(form.category)}
          </p>
          <InfoNotice tone="success" title="What happens next">
            Your materials are stored privately and will be reviewed by the audition team. Track the
            status — Submitted, Under Review, Shortlisted, Accepted or Rejected — in your dashboard.
          </InfoNotice>
          <div className="row center mt-32">
            <Button to="/dashboard" size="lg">Go to my dashboard</Button>
            <Button to="/auditions" variant="outline" size="lg">Browse more auditions</Button>
          </div>
        </div>
      </section>
    )
  }

  const closed = audition.state && audition.state !== 'open'

  return (
    <>
      <section className="section section--tight">
        <div className="container">
          <p className="eyebrow">
            <Link to={`/auditions/${audition.slug}`} className="linkbtn">{audition.title}</Link> · Application
          </p>
          <h1 className="pageheader__title">Apply to {audition.title}</h1>
          <p className="pageheader__desc">
            {[audition.agency_name, audition.country, audition.deadline ? `Deadline ${formatDateTime(audition.deadline)}` : 'Rolling deadline']
              .filter(Boolean)
              .join(' · ')}
          </p>

          {closed && (
            <InfoNotice tone="warn" title="Applications are not open">
              This posting is {audition.state === 'upcoming' ? 'not open yet' : 'closed'}. You cannot
              submit an application right now.
            </InfoNotice>
          )}

          {duplicate && (
            <InfoNotice tone="info" title="You have already applied">
              There is an existing application for this audition on your account. Check its status in
              your dashboard instead of submitting a duplicate.
            </InfoNotice>
          )}

          {error && !duplicate && <ErrorNotice>{error}</ErrorNotice>}

          {!closed && !duplicate && (
            <form className="stack stack--24 mt-32" onSubmit={submit} noValidate>
              <div className="panel">
                <div className="panel__head">
                  <h2 className="panel__title">Personal details</h2>
                </div>
                <div className="panel__body stack stack--16">
                  <div className="formrow">
                    <Field label="Full name" htmlFor="apply-name" required error={fields.full_name}>
                      <input
                        id="apply-name"
                        className="input"
                        autoComplete="name"
                        value={form.full_name}
                        onChange={(event) => update('full_name', event.target.value)}
                      />
                    </Field>
                    <Field label="Date of birth" htmlFor="apply-dob" required error={fields.date_of_birth}>
                      <input
                        id="apply-dob"
                        className="input"
                        type="date"
                        value={form.date_of_birth}
                        onChange={(event) => update('date_of_birth', event.target.value)}
                      />
                    </Field>
                  </div>

                  <div className="formrow formrow--3">
                    <Field label="Nationality" htmlFor="apply-nationality" required error={fields.nationality}>
                      <input
                        id="apply-nationality"
                        className="input"
                        value={form.nationality}
                        onChange={(event) => update('nationality', event.target.value)}
                      />
                    </Field>
                    <Field label="Gender" htmlFor="apply-gender" hint="Optional unless the listing requires it.">
                      <select
                        id="apply-gender"
                        className="input input--select"
                        value={form.gender}
                        onChange={(event) => update('gender', event.target.value)}
                      >
                        <option value="">Prefer not to say</option>
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                        <option value="nonbinary">Non-binary</option>
                      </select>
                    </Field>
                    <Field label="Category" htmlFor="apply-category" required error={fields.category}>
                      <select
                        id="apply-category"
                        className="input input--select"
                        value={form.category}
                        onChange={(event) => update('category', event.target.value)}
                      >
                        <option value="">Select a category</option>
                        {categories.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
              </div>

              <div className="panel">
                <div className="panel__head">
                  <h2 className="panel__title">Contact</h2>
                </div>
                <div className="panel__body stack stack--16">
                  <div className="formrow">
                    <Field label="Email" htmlFor="apply-email" required error={fields.email}>
                      <input
                        id="apply-email"
                        className="input"
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={(event) => update('email', event.target.value)}
                      />
                    </Field>
                    <Field label="Phone" htmlFor="apply-phone" required error={fields.phone}>
                      <input
                        id="apply-phone"
                        className="input"
                        type="tel"
                        autoComplete="tel"
                        value={form.phone}
                        onChange={(event) => update('phone', event.target.value)}
                      />
                    </Field>
                  </div>
                  <div className="formrow">
                    <Field label="Country" htmlFor="apply-country" required error={fields.country}>
                      <select
                        id="apply-country"
                        className="input input--select"
                        value={form.country}
                        onChange={(event) => update('country', event.target.value)}
                      >
                        <option value="">Select your country</option>
                        {COUNTRIES.map((country) => (
                          <option key={country} value={country}>
                            {country}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="City" htmlFor="apply-city" required error={fields.city}>
                      <input
                        id="apply-city"
                        className="input"
                        value={form.city}
                        onChange={(event) => update('city', event.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              </div>

              <div className="panel">
                <div className="panel__head">
                  <h2 className="panel__title">About you</h2>
                </div>
                <div className="panel__body stack stack--16">
                  <Field
                    label="Introduction"
                    htmlFor="apply-introduction"
                    required
                    hint="Tell us who you are and what you perform."
                    error={fields.introduction}
                  >
                    <textarea
                      id="apply-introduction"
                      className="input input--area"
                      rows={5}
                      value={form.introduction}
                      onChange={(event) => update('introduction', event.target.value)}
                    />
                  </Field>
                  <Field
                    label="Experience"
                    htmlFor="apply-experience"
                    hint="Training, performances, competitions — optional."
                  >
                    <textarea
                      id="apply-experience"
                      className="input input--area"
                      rows={4}
                      value={form.experience}
                      onChange={(event) => update('experience', event.target.value)}
                    />
                  </Field>
                </div>
              </div>

              <div className="panel">
                <div className="panel__head">
                  <h2 className="panel__title">Materials</h2>
                </div>
                <div className="panel__body stack stack--16">
                  <Field
                    label="Profile photo"
                    htmlFor="apply-photo"
                    required
                    hint="JPG, PNG or WEBP · up to 5 MB"
                    error={fields.profile_photo}
                  >
                    <div className="fileinput">
                      <input
                        id="apply-photo"
                        ref={photoRef}
                        type="file"
                        accept={IMAGE_TYPES.join(',')}
                        className="sr-only"
                        onChange={(event) => pickPhoto(event.target.files?.[0])}
                      />
                      <Button variant="outline" size="sm" onClick={() => photoRef.current?.click()}>
                        Choose image
                      </Button>
                      <span className="fileinput__meta">
                        {photo ? `${photo.name} · ${bytes(photo.size)}` : 'No image selected'}
                      </span>
                    </div>
                  </Field>

                  <Field
                    label="Audition video"
                    htmlFor="apply-video"
                    required
                    hint="MP4, MOV or WEBM · up to 50 MB"
                    error={fields.audition_video}
                  >
                    <div className="fileinput">
                      <input
                        id="apply-video"
                        ref={videoRef}
                        type="file"
                        accept={VIDEO_TYPES.join(',')}
                        className="sr-only"
                        onChange={(event) => pickVideo(event.target.files?.[0])}
                      />
                      <Button variant="outline" size="sm" onClick={() => videoRef.current?.click()}>
                        Choose video
                      </Button>
                      <span className="fileinput__meta">
                        {video ? `${video.name} · ${bytes(video.size)}` : 'No video selected'}
                      </span>
                    </div>
                  </Field>

                  <Field
                    label="Additional files"
                    htmlFor="apply-extras"
                    hint="Up to 3 files, 10 MB each — portfolio, second clip, résumé."
                    error={fields.extra_files}
                  >
                    <div className="fileinput">
                      <input
                        id="apply-extras"
                        ref={extrasRef}
                        type="file"
                        multiple
                        className="sr-only"
                        onChange={(event) => pickExtras(event.target.files)}
                      />
                      <Button variant="outline" size="sm" onClick={() => extrasRef.current?.click()}>
                        Choose files
                      </Button>
                      <span className="fileinput__meta">
                        {extras.length
                          ? extras.map((file) => `${file.name} · ${bytes(file.size)}`).join('  |  ')
                          : 'No extra files selected'}
                      </span>
                    </div>
                  </Field>

                  {busy && (
                    <div className="stack stack--8">
                      <Progress value={progress} />
                      <p className="small muted">Uploading… {progress}%</p>
                    </div>
                  )}

                  <p className="small muted">
                    By submitting you confirm the materials are your own and may be reviewed by the
                    audition team. Files are stored privately and are never listed publicly.
                  </p>
                </div>
              </div>

              <div className="form-actions">
                <Button type="submit" size="lg" loading={busy}>
                  Submit application
                </Button>
                <Button to={`/auditions/${audition.slug}`} variant="ghost" size="lg">
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {duplicate && (
            <div className="row mt-32">
              <Button to="/dashboard">Go to my dashboard</Button>
              <Button to="/auditions" variant="outline">Browse other auditions</Button>
            </div>
          )}

          <div className="mt-32">
            <Tag>{categoryLabel(audition.category)}</Tag>
          </div>
        </div>
      </section>
    </>
  )
}
