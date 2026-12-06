import DOMPurify from 'dompurify';
import { skeleton } from '../../utils';

const Footer = ({
  content,
  loading,
}: {
  content: string | null;
  loading: boolean;
}) => {
  if (!content) return null;

  return (
    <div className="card-body">
      {loading ? (
        skeleton({ widthCls: 'w-52', heightCls: 'h-6' })
      ) : (
        <div
          dangerouslySetInnerHTML={{
            __html: DOMPurify.sanitize(content, {
              ALLOWED_TAGS: ['a', 'br', 'em', 'i', 'p', 'span', 'strong'],
              ALLOWED_ATTR: ['href', 'title'],
              ALLOW_DATA_ATTR: false,
            }),
          }}
        />
      )}
    </div>
  );
};

export default Footer;
