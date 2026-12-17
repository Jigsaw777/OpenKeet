//! Session logic shared by the CLI, audio worker, and desktop shell.

mod boundary;
pub mod prep;
mod protocol;
mod session;

pub use protocol::*;
pub use session::{MAX_DIALOGUE_BYTES, MAX_DIALOGUE_TURNS, MIN_TURN_MS, Policy, Session, Work};
