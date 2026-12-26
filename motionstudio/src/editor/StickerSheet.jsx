const SETS = [
    ['Love', '❤️ 🧡 💛 💚 💙 💜 🖤 💕 💖 💘 💝 😍 🥰 😘 💋 💍 🌹 💐'],
    ['Faces', '😀 😂 🤣 😊 😎 🤩 🥳 😜 🤔 😮 😢 😭 😡 🤯 😴 🙈'],
    ['Party', '🎉 🎊 🎂 🎁 🎈 🍰 🥂 🎆 🎇 ✨ 🎵 🎶 🎤 🎧 🪔 🎄'],
    ['Cool', '🔥 ⭐ 🌟 💫 ⚡ 💥 💯 👑 🏆 💪 👍 👏 🙌 🙏 ✌️ 👉'],
    ['Nature', '🌸 🌺 🌻 🌷 🍀 🌈 ☀️ 🌙 ❄️ 🌊 🦋 🐶 🐱 🕊️ 🌴 🍁'],
];

export default function StickerSheet({ onPick, onHeart, onDone }) {
    return (<div className="ed-tsheet" role="dialog" aria-label="Stickers">
        <div className="ts-head"><b style={{ flex: 1 }}>Stickers</b><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            <button className="ts-chip" onClick={onHeart}>Animated heart and arrow</button>
            {SETS.map(([name, list]) => <div key={name}>
                <p className="ts-h">{name}</p>
                <div className="ts-list">{list.split(' ').map(e => <button key={e} className="ts-chip" style={{ fontSize: 28, minWidth: 48, minHeight: 48, padding: 4 }} aria-label={`Add sticker ${e}`} onClick={() => onPick(e)}>{e}</button>)}</div>
            </div>)}
        </div>
    </div>);
}
