// Through the door and the opening scene, into the first room.
module.exports = async (frame, page, ui) => { await ui.wait(5000); await frame.getByText('Enter', { exact: true }).click(); await ui.wait(25000); };
