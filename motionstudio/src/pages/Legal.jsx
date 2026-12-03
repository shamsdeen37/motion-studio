const P = (title, body) => () => <div className="prose"><h1>{title}</h1><p>{body}</p></div>;
export const About = P('About MotionStudio', 'MotionStudio is a browser-based video template platform. Templates, preview and MP4 export all run locally on your device.');
export const Privacy = P('Privacy Policy', 'Your photos are never uploaded. They are processed in your browser and discarded when you close the page. If advertising is enabled, ad providers may set cookies per their own policies.');
export const Terms = P('Terms and Conditions', 'You are responsible for having the rights to the photos you use. The service is provided as is, without warranty.');
