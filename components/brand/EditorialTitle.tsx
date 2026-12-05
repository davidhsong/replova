type Props = { lead: string; accent?: string; level?: 1 | 2; id?: string }

export function EditorialTitle({ lead, accent, level = 2, id }: Props) {
  const Tag = level === 1 ? 'h1' : 'h2'
  return <Tag id={id} className="editorial-title">{lead}{accent && <>{' '}<span className="title-accent">{accent}</span></>}</Tag>
}
